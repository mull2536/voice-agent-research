// server/routes/memories.js
const express = require('express');
const router = express.Router();
const fs = require('fs').promises;
const path = require('path');
const logger = require('../utils/logger');
const config = require('../config');
const supabase = require('../db/supabase');

// Get RAG service instance for user
async function getRagServiceForUser(userId) {
    const { getRAGServiceForUser } = require('../services/rag');
    return await getRAGServiceForUser(userId);
}

// Note: Memories are now stored per-user in Supabase database (memories table)
// Old file-based storage has been removed

// Get memories with pagination
router.get('/', async (req, res) => {
    try {
        const userId = req.user.id;
        const offset = parseInt(req.query.offset) || 0;
        const limit = parseInt(req.query.limit) || 8;

        // Get total count
        const { count, error: countError } = await supabase
            .from('memories')
            .select('*', { count: 'exact', head: true })
            .eq('user_id', userId);

        if (countError) {
            throw countError;
        }

        // Get paginated memories
        const { data: memories, error } = await supabase
            .from('memories')
            .select('*')
            .eq('user_id', userId)
            .order('memory_date', { ascending: false })
            .range(offset, offset + limit - 1);

        if (error) {
            throw error;
        }

        // Check if there are more memories beyond this page
        const hasMore = (offset + limit) < (count || 0);

        // Transform to match expected format
        const transformedMemories = (memories || []).map(mem => ({
            id: mem.id,
            title: mem.title,
            date: mem.memory_date,
            tags: mem.tags || [],
            text: mem.content,
            timestamp: mem.created_at
        }));

        res.json({
            success: true,
            memories: transformedMemories,
            hasMore: hasMore,
            total: count || 0
        });
    } catch (error) {
        logger.error('Failed to load memories:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to load memories'
        });
    }
});

// Add new memory
router.post('/', async (req, res) => {
    try {
        const userId = req.user.id;
        const { title, date, tags, text } = req.body;

        logger.info('Add memory request:', { title, date, tags: tags?.length, textLength: text?.length });

        if (!title || !date || !text) {
            return res.status(400).json({
                success: false,
                error: 'Missing required fields'
            });
        }

        // Save memory to database
        const { data: newMemory, error } = await supabase
            .from('memories')
            .insert([{
                user_id: userId,
                title,
                memory_date: date,
                tags: tags || [],
                content: text
            }])
            .select()
            .single();

        if (error) {
            throw error;
        }

        logger.info('Memory saved successfully');

        // Transform to match expected format
        const transformedMemory = {
            id: newMemory.id,
            title: newMemory.title,
            date: newMemory.memory_date,
            tags: newMemory.tags || [],
            text: newMemory.content,
            timestamp: newMemory.created_at
        };

        res.json({
            success: true,
            memory: transformedMemory
        });
    } catch (error) {
        logger.error('Failed to add memory:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to add memory'
        });
    }
});

// Update memory (note: :index is now :id for database ID)
router.put('/:id', async (req, res) => {
    try {
        const userId = req.user.id;
        const { id } = req.params;
        const { title, date, tags, text } = req.body;

        if (!title || !date || !text) {
            return res.status(400).json({
                success: false,
                error: 'Missing required fields'
            });
        }

        // Update memory in database
        const { data: updatedMemory, error } = await supabase
            .from('memories')
            .update({
                title,
                memory_date: date,
                tags: tags || [],
                content: text,
                updated_at: new Date().toISOString()
            })
            .eq('id', id)
            .eq('user_id', userId) // Ensure user owns this memory
            .select()
            .single();

        if (error) {
            throw error;
        }

        if (!updatedMemory) {
            return res.status(404).json({
                success: false,
                error: 'Memory not found'
            });
        }

        // Transform to match expected format
        const transformedMemory = {
            id: updatedMemory.id,
            title: updatedMemory.title,
            date: updatedMemory.memory_date,
            tags: updatedMemory.tags || [],
            text: updatedMemory.content,
            timestamp: updatedMemory.created_at
        };

        res.json({
            success: true,
            memory: transformedMemory
        });
    } catch (error) {
        logger.error('Failed to update memory:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to update memory'
        });
    }
});

// Delete memories (note: now expects IDs instead of indices)
router.post('/delete', async (req, res) => {
    try {
        const userId = req.user.id;
        const { ids } = req.body;

        logger.info('Delete memories request for IDs:', ids);

        if (!ids || !Array.isArray(ids)) {
            return res.status(400).json({
                success: false,
                error: 'No IDs provided'
            });
        }

        let deletedCount = 0;
        const errors = [];

        for (const id of ids) {
            try {
                const { error } = await supabase
                    .from('memories')
                    .delete()
                    .eq('id', id)
                    .eq('user_id', userId); // Ensure user owns this memory

                if (error) {
                    throw error;
                }

                deletedCount++;
                logger.info(`Deleted memory with ID ${id}`);
            } catch (error) {
                logger.error(`Failed to delete memory ${id}:`, error);
                errors.push({ id, error: error.message });
            }
        }

        logger.info(`Successfully deleted ${deletedCount} memories`);

        const response = {
            success: true,
            deletedCount,
            message: `Deleted ${deletedCount} memories`
        };

        if (errors.length > 0) {
            response.errors = errors;
        }

        res.json(response);
    } catch (error) {
        logger.error('Failed to delete memories:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to delete memories'
        });
    }
});

module.exports = router;