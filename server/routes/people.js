const express = require('express');
const router = express.Router();
const supabase = require('../db/supabase');
const logger = require('../utils/logger');

// Get all people
router.get('/', async (req, res) => {
    try {
        const userId = req.user.id;

        const { data: people, error } = await supabase
            .from('people')
            .select('*')
            .eq('user_id', userId)
            .order('created_at', { ascending: false });

        if (error) {
            throw error;
        }

        res.json({ success: true, people: people || [] });
    } catch (error) {
        logger.error('Failed to get people:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Add a person
router.post('/', async (req, res) => {
    try {
        const userId = req.user.id;
        const { name, notes } = req.body;

        if (!name) {
            return res.status(400).json({
                success: false,
                error: 'Name is required'
            });
        }

        const { data: person, error } = await supabase
            .from('people')
            .insert([{
                user_id: userId,
                name,
                notes: notes || ''
            }])
            .select()
            .single();

        if (error) {
            throw error;
        }

        res.json({ success: true, person });
    } catch (error) {
        logger.error('Failed to add person:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Update a person
router.put('/:id', async (req, res) => {
    try {
        const userId = req.user.id;
        const { id } = req.params;
        const updates = req.body;

        const { data: person, error } = await supabase
            .from('people')
            .update({
                name: updates.name,
                notes: updates.notes,
                updated_at: new Date().toISOString()
            })
            .eq('id', id)
            .eq('user_id', userId) // Ensure user owns this person
            .select()
            .single();

        if (error) {
            throw error;
        }

        if (!person) {
            return res.status(404).json({ success: false, error: 'Person not found' });
        }

        res.json({ success: true, person });
    } catch (error) {
        logger.error('Failed to update person:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Delete a person
router.delete('/:id', async (req, res) => {
    try {
        const userId = req.user.id;
        const { id } = req.params;

        const { error } = await supabase
            .from('people')
            .delete()
            .eq('id', id)
            .eq('user_id', userId); // Ensure user owns this person

        if (error) {
            throw error;
        }

        res.json({ success: true });
    } catch (error) {
        logger.error('Failed to delete person:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Get person context
router.get('/:id/context', async (req, res) => {
    try {
        const userId = req.user.id;
        const { id } = req.params;

        // Get person to ensure it belongs to user
        const { data: person, error: personError } = await supabase
            .from('people')
            .select('*')
            .eq('id', id)
            .eq('user_id', userId)
            .single();

        if (personError || !person) {
            return res.status(404).json({ success: false, error: 'Person not found' });
        }

        // Return person notes as context (can be enhanced with chat history later)
        const context = person.notes || '';

        res.json({ success: true, context });
    } catch (error) {
        logger.error('Failed to get person context:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

module.exports = router;