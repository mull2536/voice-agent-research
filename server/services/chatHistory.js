// server/services/chatHistory.js
const fs = require('fs').promises;
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const { FaissStore } = require('@langchain/community/vectorstores/faiss');
const { OpenAIEmbeddings } = require('@langchain/openai');
const { RecursiveCharacterTextSplitter } = require('langchain/text_splitter');
const logger = require('../utils/logger');
const { performance } = require('perf_hooks');
const config = require('../config');
const supabase = require('../db/supabase');

class ChatHistoryService {
    constructor() {
        this.embeddings = new OpenAIEmbeddings({
            openAIApiKey: process.env.OPENAI_API_KEY,
            modelName: config.rag.embeddingModel || 'text-embedding-ada-002'
        });

        // Use RAG settings for text splitter
        this.textSplitter = new RecursiveCharacterTextSplitter({
            chunkSize: config.rag.chunkSize || 1000,
            chunkOverlap: config.rag.chunkOverlap || 200
        });

        // Use RAG topK setting
        this.topK = config.rag.topK || 5;

        // Keep minSimilarity as instance property (different from RAG)
        this.minSimilarity = 0.5;

        // Store vector stores per user in memory
        this.userVectorStores = new Map();
        this.isInitialized = false;
    }

    async initialize() {
        try {
            this.isInitialized = true;
            logger.info('Chat history service initialized (database-backed)');
        } catch (error) {
            logger.error('Failed to initialize chat history service:', error);
            throw error;
        }
    }

    /**
     * Get or create vector store path for a specific user
     */
    getUserVectorStorePath(userId) {
        return path.join(config.getUserPaths(userId).baseDir, 'chat_vector_store');
    }

    /**
     * Get vector store for a specific user (lazy loading)
     */
    async getUserVectorStore(userId) {
        if (this.userVectorStores.has(userId)) {
            return this.userVectorStores.get(userId);
        }

        const vectorStorePath = this.getUserVectorStorePath(userId);

        try {
            // Ensure directory exists
            await fs.mkdir(vectorStorePath, { recursive: true });

            // Check if vector store exists
            const vectorStoreExists = await this.checkVectorStoreExists(vectorStorePath);

            let vectorStore;
            if (vectorStoreExists) {
                vectorStore = await FaissStore.load(vectorStorePath, this.embeddings);
                logger.info(`Loaded existing vector store for user ${userId}`);
            } else {
                // Create new vector store
                const initText = 'Welcome to VoxAI. This is the initial setup of the chat history vector store.';
                vectorStore = await FaissStore.fromTexts(
                    [initText],
                    [{
                        type: 'initialization',
                        timestamp: new Date().toISOString(),
                        userId: userId
                    }],
                    this.embeddings
                );
                await vectorStore.save(vectorStorePath);
                logger.info(`Created new vector store for user ${userId}`);
            }

            this.userVectorStores.set(userId, vectorStore);
            return vectorStore;

        } catch (error) {
            logger.error(`Failed to initialize vector store for user ${userId}:`, error);
            return null;
        }
    }

    async checkVectorStoreExists(vectorStorePath) {
        try {
            await fs.access(path.join(vectorStorePath, 'docstore.json'));
            await fs.access(path.join(vectorStorePath, 'faiss.index'));
            return true;
        } catch (error) {
            return false;
        }
    }

    /**
     * Save a conversation exchange to the database
     * @param {string} userId - User UUID
     * @param {string} personId - Person UUID
     * @param {string} personName - Person name
     * @param {string} personNotes - Person notes
     * @param {string} userMessage - User's message
     * @param {string} selectedResponse - Assistant's response (can be null)
     * @param {Array} ragContext - RAG context used
     */
    async saveConversation(userId, personId, personName, personNotes, userMessage, selectedResponse, ragContext = []) {
        const startTime = performance.now();

        try {
            if (!userId) {
                throw new Error('userId is required for saveConversation');
            }

            const timestamp = new Date().toISOString();

            // Find or create conversation for this user and person
            let { data: conversation, error: convError } = await supabase
                .from('conversations')
                .select('*')
                .eq('user_id', userId)
                .eq('person_name', personName)
                .single();

            if (convError && convError.code !== 'PGRST116') { // PGRST116 = no rows returned
                throw convError;
            }

            if (!conversation) {
                // Create new conversation
                const { data: newConv, error: insertError } = await supabase
                    .from('conversations')
                    .insert([{
                        user_id: userId,
                        person_id: personId,
                        person_name: personName,
                        person_notes: personNotes || ''
                    }])
                    .select()
                    .single();

                if (insertError) throw insertError;
                conversation = newConv;
                logger.info(`Created new conversation for user ${userId}, person ${personName}`);
            }

            // Check if we're updating an existing unresponded exchange
            let existingExchange = null;
            if (selectedResponse) {
                const { data: exchanges, error: queryError } = await supabase
                    .from('exchanges')
                    .select('*')
                    .eq('conversation_id', conversation.id)
                    .eq('user_message', userMessage)
                    .is('assistant_response', null)
                    .gte('timestamp', new Date(Date.now() - 5 * 60 * 1000).toISOString()) // Last 5 minutes
                    .order('timestamp', { ascending: false })
                    .limit(1);

                if (!queryError && exchanges && exchanges.length > 0) {
                    existingExchange = exchanges[0];
                }
            }

            if (existingExchange) {
                // Update existing exchange
                const { error: updateError } = await supabase
                    .from('exchanges')
                    .update({
                        assistant_response: selectedResponse,
                        timestamp: timestamp,
                        rag_context: ragContext
                    })
                    .eq('id', existingExchange.id);

                if (updateError) throw updateError;

                // Add to vector store
                await this.addExchangeToVectorStore(userId, {
                    ...existingExchange,
                    assistant_response: selectedResponse
                }, conversation);

                logger.info(`Updated exchange for user ${userId}`);
            } else {
                // Create new exchange
                const { data: newExchange, error: insertError } = await supabase
                    .from('exchanges')
                    .insert([{
                        conversation_id: conversation.id,
                        user_message: userMessage,
                        assistant_response: selectedResponse || null,
                        rag_context: ragContext,
                        vectorized: false
                    }])
                    .select()
                    .single();

                if (insertError) throw insertError;

                // Always add to vector store immediately (regardless of response)
                await this.addExchangeToVectorStore(userId, newExchange, conversation);

                logger.info(`Created new exchange for user ${userId}`);
            }

            const endTime = performance.now();
            logger.info(`Saved conversation in ${(endTime - startTime).toFixed(2)}ms`);

            return conversation;

        } catch (error) {
            logger.error('Failed to save conversation:', error);
            throw error;
        }
    }

    async addExchangeToVectorStore(userId, exchange, conversation) {
        try {
            const vectorStore = await this.getUserVectorStore(userId);
            if (!vectorStore) {
                logger.warn(`Vector store not available for user ${userId}`);
                return;
            }

            // Determine exchange type and format text accordingly
            let combinedText;
            let exchangeType;

            if (exchange.user_message === '[SPEAK_MESSAGE]') {
                // Speak-only message (TTS request)
                combinedText = `User: [Direct speech request]\nAssistant: ${exchange.assistant_response}`;
                exchangeType = 'speak_only';
            } else if (!exchange.assistant_response) {
                // Unanswered user message
                combinedText = `User: ${exchange.user_message}\nAssistant: [No response selected]`;
                exchangeType = 'unanswered';
            } else {
                // Complete exchange
                combinedText = `User: ${exchange.user_message}\nAssistant: ${exchange.assistant_response}`;
                exchangeType = 'complete';
            }

            await vectorStore.addDocuments([{
                pageContent: combinedText,
                metadata: {
                    type: 'chat_exchange',
                    userId: userId,
                    person: conversation.person_name,
                    person_notes: conversation.person_notes,
                    timestamp: exchange.timestamp,
                    conversation_id: conversation.id,
                    exchange_id: exchange.id,
                    exchange_type: exchangeType,
                    exchange_user: exchange.user_message,
                    exchange_assistant: exchange.assistant_response,
                    has_response: !!exchange.assistant_response
                }
            }]);

            // Save vector store
            const vectorStorePath = this.getUserVectorStorePath(userId);
            await vectorStore.save(vectorStorePath);

            // Mark as vectorized with exchange type
            await supabase
                .from('exchanges')
                .update({
                    vectorized: true,
                    exchange_type: exchangeType
                })
                .eq('id', exchange.id);

            logger.info(`Added ${exchangeType} exchange to vector store for user ${userId}`);

        } catch (error) {
            logger.error(`Failed to add exchange to vector store for user ${userId}:`, error);
        }
    }

    /**
     * Search relevant conversation history for a user
     * @param {string} userId - User UUID
     * @param {string} query - Search query
     * @param {number} topK - Number of results
     * @param {number} minSimilarity - Minimum similarity threshold
     */
    async searchRelevantHistory(userId, query, topK, minSimilarity) {
        const startTime = performance.now();

        if (!userId) {
            logger.warn('searchRelevantHistory called without userId');
            return [];
        }

        const k = topK !== undefined ? topK : this.topK;
        const threshold = minSimilarity !== undefined ? minSimilarity : this.minSimilarity;

        try {
            const vectorStore = await this.getUserVectorStore(userId);
            if (!vectorStore) {
                logger.warn(`Vector store not available for user ${userId}`);
                return [];
            }

            // Search for similar conversations
            const searchResults = await vectorStore.similaritySearchWithScore(
                query,
                k * 2 // Get more results to filter
            );

            // Filter by similarity threshold and user
            const filteredResults = searchResults
                .filter(([doc, score]) => {
                    return score >= threshold && doc.metadata.userId === userId;
                })
                .map(([doc, score]) => ({
                    userMessage: doc.metadata.exchange_user,
                    assistantResponse: doc.metadata.exchange_assistant,
                    timestamp: doc.metadata.timestamp,
                    person: doc.metadata.person,
                    exchange_type: doc.metadata.exchange_type,
                    score: score
                }));

            // Apply time decay to results
            const decayedResults = this.applyTimeDecay(filteredResults);

            // Sort by decayed score and limit
            const relevantResults = decayedResults
                .sort((a, b) => b.decayedScore - a.decayedScore)
                .slice(0, k);

            const endTime = performance.now();
            logger.info(`Searched chat history for user ${userId} in ${(endTime - startTime).toFixed(2)}ms`);

            return relevantResults;

        } catch (error) {
            logger.error(`Failed to search chat history for user ${userId}:`, error);
            return [];
        }
    }

    /**
     * Get recent conversation context for a specific person
     * @param {string} userId - User UUID
     * @param {string} personName - Person name
     * @param {number} limit - Number of exchanges to retrieve
     */
    async getPersonContext(userId, personName, limit) {
        const startTime = performance.now();

        if (!userId) {
            logger.warn('getPersonContext called without userId');
            return null;
        }

        const maxResults = limit !== undefined ? limit : this.topK;

        try {
            // Find conversation for this user and person
            const { data: conversation, error: convError } = await supabase
                .from('conversations')
                .select('id, person_notes')
                .eq('user_id', userId)
                .eq('person_name', personName)
                .single();

            if (convError || !conversation) {
                logger.info(`No conversation found for user ${userId}, person ${personName}`);
                return null;
            }

            // Get recent exchanges
            const { data: exchanges, error: exchError } = await supabase
                .from('exchanges')
                .select('*')
                .eq('conversation_id', conversation.id)
                .order('timestamp', { ascending: false })
                .limit(maxResults);

            if (exchError) throw exchError;

            if (!exchanges || exchanges.length === 0) {
                return null;
            }

            // Build context string
            const contextParts = [];
            for (const exchange of exchanges.reverse()) { // Reverse to chronological order
                contextParts.push(`[${new Date(exchange.timestamp).toLocaleString()}] User: ${exchange.user_message}`);
                if (exchange.assistant_response) {
                    contextParts.push(`Assistant: ${exchange.assistant_response}`);
                }
            }

            const endTime = performance.now();
            logger.info(`Retrieved person context for user ${userId} in ${(endTime - startTime).toFixed(2)}ms`);

            return contextParts.join('\n');

        } catch (error) {
            logger.error(`Failed to get person context for user ${userId}:`, error);
            return null;
        }
    }

    /**
     * Apply time-based decay to search results
     * More recent conversations get higher weight
     */
    applyTimeDecay(results, config = {}) {
        const {
            decayFactor = 0.95,
            maxAgeDays = 180,
            speakOnlyWeight = 0.8,
            unansweredWeight = 0.9
        } = config;

        const now = Date.now();
        const maxAgeMs = maxAgeDays * 24 * 60 * 60 * 1000;

        return results.map(result => {
            const age = now - new Date(result.timestamp).getTime();
            const daysSinceCreation = age / (24 * 60 * 60 * 1000);

            // Exponential decay: score * (decayFactor ^ days)
            let decayMultiplier = Math.pow(decayFactor, daysSinceCreation);

            // Hard cutoff for very old conversations
            if (age > maxAgeMs) {
                decayMultiplier *= 0.1;  // 90% reduction for ancient history
            }

            // Apply type-specific weights
            let typeWeight = 1.0;
            if (result.exchange_type === 'speak_only') {
                typeWeight = speakOnlyWeight;
            } else if (result.exchange_type === 'unanswered') {
                typeWeight = unansweredWeight;
            }
            // 'complete' exchanges keep full weight (1.0)

            const finalScore = result.score * decayMultiplier * typeWeight;

            return {
                ...result,
                originalScore: result.score,
                decayMultiplier: decayMultiplier,
                typeWeight: typeWeight,
                decayedScore: finalScore,
                daysOld: Math.round(daysSinceCreation * 10) / 10  // Round to 1 decimal
            };
        });
    }

    /**
     * Get statistics for a user's chat history
     * @param {string} userId - User UUID
     */
    async getStats(userId) {
        try {
            if (!userId) {
                return { initialized: false, error: 'userId required' };
            }

            // Count conversations
            const { count: conversationCount, error: convError } = await supabase
                .from('conversations')
                .select('*', { count: 'exact', head: true })
                .eq('user_id', userId);

            if (convError) throw convError;

            // Count exchanges
            const { count: exchangeCount, error: exchError } = await supabase
                .from('exchanges')
                .select('*, conversations!inner(user_id)', { count: 'exact', head: true })
                .eq('conversations.user_id', userId);

            if (exchError) throw exchError;

            // Get per-person stats
            const { data: conversations, error: listError } = await supabase
                .from('conversations')
                .select('person_name, updated_at')
                .eq('user_id', userId);

            if (listError) throw listError;

            const peopleStats = {};
            for (const conv of conversations || []) {
                // Count exchanges for this conversation
                const { count, error } = await supabase
                    .from('exchanges')
                    .select('*', { count: 'exact', head: true })
                    .eq('conversation_id', conv.id);

                if (!error) {
                    peopleStats[conv.person_name] = {
                        exchanges: count || 0,
                        lastInteraction: conv.updated_at
                    };
                }
            }

            const vectorStoreExists = this.userVectorStores.has(userId);

            return {
                initialized: this.isInitialized,
                userId,
                totalConversations: conversationCount || 0,
                totalExchanges: exchangeCount || 0,
                peopleStats,
                vectorStoreExists
            };

        } catch (error) {
            logger.error(`Failed to get chat history stats for user ${userId}:`, error);
            return { initialized: false, error: error.message };
        }
    }

    /**
     * Delete all chat history for a user (GDPR compliance)
     * @param {string} userId - User UUID
     */
    async deleteUserHistory(userId) {
        try {
            if (!userId) {
                throw new Error('userId is required');
            }

            // Delete all conversations (cascades to exchanges)
            const { error } = await supabase
                .from('conversations')
                .delete()
                .eq('user_id', userId);

            if (error) throw error;

            // Delete vector store
            const vectorStorePath = this.getUserVectorStorePath(userId);
            try {
                await fs.rm(vectorStorePath, { recursive: true, force: true });
            } catch (fsError) {
                logger.warn(`Failed to delete vector store for user ${userId}:`, fsError);
            }

            // Remove from memory
            this.userVectorStores.delete(userId);

            logger.info(`Deleted all chat history for user ${userId}`);

        } catch (error) {
            logger.error(`Failed to delete chat history for user ${userId}:`, error);
            throw error;
        }
    }
}

module.exports = ChatHistoryService;
