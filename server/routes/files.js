// server/routes/files.js
const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs').promises;
const logger = require('../utils/logger');
const config = require('../config');
const supabase = require('../db/supabase');

// Get RAG service instance for user
async function getRagServiceForUser(userId) {
    const { getRAGServiceForUser } = require('../services/rag');
    return await getRAGServiceForUser(userId);
}

// Configure multer for file uploads
const storage = multer.diskStorage({
    destination: async (req, file, cb) => {
        // Get user-specific path
        const userId = req.user.id;
        const userPaths = config.getUserPaths(userId);
        const uploadPath = userPaths.knowledgeBase;

        try {
            await fs.mkdir(uploadPath, { recursive: true });
            cb(null, uploadPath);
        } catch (error) {
            cb(error);
        }
    },
    filename: (req, file, cb) => {
        // Sanitize filename and make it unique
        const timestamp = Date.now();
        const sanitized = file.originalname.replace(/[^a-zA-Z0-9.-]/g, '_');
        cb(null, `${timestamp}_${sanitized}`);
    }
});

const fileFilter = (req, file, cb) => {
    const allowedTypes = [
        '.txt', 
        '.md', 
        '.json', 
        '.pdf', 
        '.docx',
        '.csv',   // ADD THIS
        '.xlsx'   // ADD THIS
    ];
    
    const ext = path.extname(file.originalname).toLowerCase();
    
    if (allowedTypes.includes(ext)) {
        cb(null, true);
    } else {
        cb(new Error(`File type ${ext} not supported`));
    }
};

const upload = multer({
    storage,
    fileFilter: fileFilter,
    limits: {
        fileSize: 10 * 1024 * 1024 // 10MB limit
    }
});

// Get all files with indexing status
router.get('/', async (req, res) => {
    try {
        const userId = req.user.id;

        // Get files from database for this user
        const { data: files, error } = await supabase
            .from('kb_files')
            .select('*')
            .eq('user_id', userId)
            .order('created_at', { ascending: false});

        if (error) {
            throw error;
        }

        // Transform to match expected format
        const fileData = (files || []).map(file => ({
            id: file.id,
            name: file.filename,
            originalName: file.original_filename,
            size: file.file_size,
            mimeType: file.mime_type,
            modified: file.updated_at || file.created_at,
            indexed: file.indexed || false,
            indexing: false
        }));

        res.json({
            success: true,
            files: fileData
        });
    } catch (error) {
        logger.error('Failed to list files:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to list files'
        });
    }
});

// Upload files
router.post('/upload', upload.array('files', 10), async (req, res) => {
    try {
        const userId = req.user.id;

        if (!req.files || req.files.length === 0) {
            return res.status(400).json({
                success: false,
                error: 'No files uploaded'
            });
        }

        const ragService = await getRagServiceForUser(userId);
        const uploadedFiles = [];
        const userPaths = config.getUserPaths(userId);

        // Start indexing each file
        for (const file of req.files) {
            const filePath = path.join(userPaths.knowledgeBase, file.filename);

            // Save file metadata to database
            const { data: fileRecord, error: dbError } = await supabase
                .from('kb_files')
                .insert([{
                    user_id: userId,
                    filename: file.filename,
                    original_filename: file.originalname,
                    file_path: filePath,
                    file_size: file.size,
                    mime_type: file.mimetype,
                    indexed: false
                }])
                .select()
                .single();

            if (dbError) {
                logger.error(`Failed to save file metadata for ${file.filename}:`, dbError);
                continue;
            }

            uploadedFiles.push(file.filename);

            // Emit indexing started event
            if (req.app.locals.io) {
                req.app.locals.io.emit('file-indexing-progress', {
                    filename: file.filename,
                    status: 'indexing'
                });
            }

            // Index the file
            if (ragService && ragService.indexFile) {
                ragService.indexFile(filePath).then(async () => {
                    // Update indexed status in database
                    await supabase
                        .from('kb_files')
                        .update({ indexed: true })
                        .eq('id', fileRecord.id);

                    // Emit indexing completed event
                    if (req.app.locals.io) {
                        req.app.locals.io.emit('file-indexing-progress', {
                            filename: file.filename,
                            status: 'completed'
                        });
                    }
                }).catch(error => {
                    logger.error(`Failed to index ${file.filename}:`, error);
                    if (req.app.locals.io) {
                        req.app.locals.io.emit('file-indexing-progress', {
                            filename: file.filename,
                            status: 'failed'
                        });
                    }
                });
            }
        }

        res.json({
            success: true,
            uploadedFiles,
            message: `Uploaded ${uploadedFiles.length} files`
        });
    } catch (error) {
        logger.error('Failed to upload files:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to upload files'
        });
    }
});

// Delete files
router.post('/delete', async (req, res) => {
    try {
        const userId = req.user.id;
        const { filenames } = req.body;

        if (!filenames || !Array.isArray(filenames)) {
            return res.status(400).json({
                success: false,
                error: 'No filenames provided'
            });
        }

        logger.info('Delete request for files:', filenames);

        const ragService = await getRagServiceForUser(userId);
        let deletedCount = 0;
        const errors = [];

        for (const filename of filenames) {
            try {
                // Get file record from database (ensuring it belongs to user)
                const { data: fileRecord, error: fetchError } = await supabase
                    .from('kb_files')
                    .select('*')
                    .eq('filename', filename)
                    .eq('user_id', userId)
                    .single();

                if (fetchError || !fileRecord) {
                    errors.push({ filename, error: 'File not found or access denied' });
                    continue;
                }

                const filePath = fileRecord.file_path;

                // Delete physical file
                try {
                    await fs.access(filePath);
                    await fs.unlink(filePath);
                    logger.info(`Deleted physical file: ${filename}`);
                } catch (fsError) {
                    logger.warn(`Physical file not found: ${filename}`, fsError);
                }

                // Remove from vector store index if RAG service is available
                if (ragService && ragService.removeFile) {
                    await ragService.removeFile(filename);
                    logger.info(`Removed from index: ${filename}`);
                }

                // Delete from database
                const { error: deleteError } = await supabase
                    .from('kb_files')
                    .delete()
                    .eq('id', fileRecord.id);

                if (deleteError) {
                    throw deleteError;
                }

                deletedCount++;
            } catch (error) {
                logger.error(`Failed to delete ${filename}:`, error);
                errors.push({ filename, error: error.message });
            }
        }

        const response = {
            success: true,
            deletedCount,
            totalRequested: filenames.length,
            message: `Deleted ${deletedCount} of ${filenames.length} files`
        };

        if (errors.length > 0) {
            response.errors = errors;
        }

        res.json(response);
    } catch (error) {
        logger.error('Failed to delete files:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to delete files'
        });
    }
});

module.exports = router;