// server/routes/urls.js
const express = require('express');
const router = express.Router();
const logger = require('../utils/logger');
const supabase = require('../db/supabase');

// Get RAG service instance for user
async function getRagServiceForUser(userId) {
    const { getRAGServiceForUser } = require('../services/rag');
    return await getRAGServiceForUser(userId);
}

// Get all indexed URLs
router.get('/', async (req, res) => {
    try {
        const userId = req.user.id;

        // Get URLs from database for this user
        const { data: urls, error } = await supabase
            .from('kb_urls')
            .select('*')
            .eq('user_id', userId)
            .order('created_at', { ascending: false });

        if (error) {
            throw error;
        }

        // Transform to match expected format (if needed)
        const urlData = (urls || []).map(url => ({
            key: url.id,
            url: url.url,
            title: url.title,
            chunks: url.chunk_count || 0,
            indexed: url.indexed || false,
            createdAt: url.created_at
        }));

        res.json({
            success: true,
            urls: urlData
        });
    } catch (error) {
        logger.error('Failed to get indexed URLs:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get indexed URLs'
        });
    }
});

// Add URL to index
router.post('/add', async (req, res) => {
    try {
        const userId = req.user.id;
        const { url } = req.body;

        if (!url) {
            return res.status(400).json({
                success: false,
                error: 'URL is required'
            });
        }

        // Basic URL validation
        try {
            new URL(url);
        } catch (e) {
            return res.status(400).json({
                success: false,
                error: 'Invalid URL format'
            });
        }

        // Check if URL already exists for this user
        const { data: existing } = await supabase
            .from('kb_urls')
            .select('id')
            .eq('user_id', userId)
            .eq('url', url)
            .single();

        if (existing) {
            return res.status(400).json({
                success: false,
                existing: true,
                error: 'This URL is already indexed. Use the Update button to refresh it.'
            });
        }

        const ragService = await getRagServiceForUser(userId);

        if (!ragService || !ragService.isInitialized) {
            return res.status(500).json({
                success: false,
                error: 'RAG service not available'
            });
        }

        logger.info(`Indexing URL: ${url}`);

        const result = await ragService.indexURL(url);

        // Check for failures
        if (!result.success) {
            return res.status(400).json({
                success: false,
                error: result.error || 'Failed to index URL'
            });
        }

        // Save URL to database
        const { data: urlRecord, error: dbError } = await supabase
            .from('kb_urls')
            .insert([{
                user_id: userId,
                url: result.url,
                title: result.title || 'Untitled',
                chunk_count: result.chunks || 0,
                indexed: true
            }])
            .select()
            .single();

        if (dbError) {
            throw dbError;
        }

        res.json({
            success: true,
            url: result.url,
            title: result.title,
            chunks: result.chunks,
            key: urlRecord.id
        });
    } catch (error) {
        logger.error('Failed to index URL:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to index URL'
        });
    }
});

// Refresh URL (re-fetch and update)
router.post('/:key/refresh', async (req, res) => {
    try {
        const userId = req.user.id;
        const { key } = req.params;

        // Get URL record from database
        const { data: urlRecord, error: fetchError } = await supabase
            .from('kb_urls')
            .select('*')
            .eq('id', key)
            .eq('user_id', userId)
            .single();

        if (fetchError || !urlRecord) {
            return res.status(404).json({
                success: false,
                error: 'URL not found'
            });
        }

        const ragService = await getRagServiceForUser(userId);

        if (!ragService || !ragService.isInitialized) {
            return res.status(500).json({
                success: false,
                error: 'RAG service not available'
            });
        }

        logger.info(`Refreshing URL: ${urlRecord.url}`);

        // Remove old entry from vector store
        await ragService.removeURL(key);

        // Re-index the URL
        const result = await ragService.indexURL(urlRecord.url);

        // Update database record
        const { data: updated, error: updateError } = await supabase
            .from('kb_urls')
            .update({
                title: result.title || urlRecord.title,
                chunk_count: result.chunks || 0,
                indexed: true,
                updated_at: new Date().toISOString()
            })
            .eq('id', key)
            .select()
            .single();

        if (updateError) {
            throw updateError;
        }

        res.json({
            success: true,
            url: result.url,
            title: result.title,
            chunks: result.chunks,
            key: key
        });
    } catch (error) {
        logger.error('Failed to refresh URL:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to refresh URL'
        });
    }
});

// Remove URL from index
router.delete('/:key', async (req, res) => {
    try {
        const userId = req.user.id;
        const { key } = req.params;

        // Get URL record from database (ensuring it belongs to user)
        const { data: urlRecord, error: fetchError } = await supabase
            .from('kb_urls')
            .select('*')
            .eq('id', key)
            .eq('user_id', userId)
            .single();

        if (fetchError || !urlRecord) {
            return res.status(404).json({
                success: false,
                error: 'URL not found or access denied'
            });
        }

        const ragService = await getRagServiceForUser(userId);

        if (!ragService || !ragService.isInitialized) {
            return res.status(500).json({
                success: false,
                error: 'RAG service not available'
            });
        }

        logger.info(`Removing URL with key: ${key}`);

        // Remove from vector store
        await ragService.removeURL(key);

        // Delete from database
        const { error: deleteError } = await supabase
            .from('kb_urls')
            .delete()
            .eq('id', key);

        if (deleteError) {
            throw deleteError;
        }

        res.json({
            success: true,
            message: 'URL removed from index'
        });
    } catch (error) {
        logger.error('Failed to remove URL:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to remove URL'
        });
    }
});

module.exports = router;