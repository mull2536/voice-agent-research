/**
 * DEPRECATED: SimpleDataStore
 *
 * This file-based data store is DEPRECATED for multi-user applications.
 * All data operations should now use Supabase database with proper user_id filtering.
 *
 * Migration:
 * - Settings: Use server/routes/settings.js with Supabase user_settings table
 * - People: Use server/routes/people.js with Supabase people table
 * - All queries must filter by user_id for proper multi-user isolation
 *
 * This file is kept only for backward compatibility and will be removed in future versions.
 */

const fs = require('fs').promises;
const path = require('path');
const logger = require('../utils/logger');
const supabase = require('../db/supabase');

class SimpleDataStore {
    constructor() {
        logger.warn('SimpleDataStore is deprecated - use Supabase database instead');
        this.dataPath = path.join(__dirname, '../../data');
        this.settingsFile = path.join(this.dataPath, 'settings.json');
        this.peopleFile = path.join(this.dataPath, 'people.json');
    }

    async ensureDataFiles() {
        // No-op - data is now in database
        logger.info('SimpleDataStore: File-based storage disabled, using database');
    }

    async fileExists(filePath) {
        try {
            await fs.access(filePath);
            return true;
        } catch {
            return false;
        }
    }

    // DEPRECATED: Use Supabase user_settings table with userId filter
    async getSettings() {
        logger.warn('DEPRECATED: getSettings() should not be called. Use Supabase user_settings table.');
        return {};
    }

    // DEPRECATED: Use Supabase people table with userId filter
    async getPeople() {
        logger.warn('DEPRECATED: getPeople() should not be called. Use Supabase people table with user_id filter.');
        return [];
    }

    // DEPRECATED: Use Supabase people table with userId filter
    async findPersonById(personId) {
        logger.warn('DEPRECATED: findPersonById() should not be called. Use Supabase people table with user_id filter.');
        return null;
    }

    // DEPRECATED: Use Supabase people table with userId filter
    async savePerson(person) {
        logger.warn('DEPRECATED: savePerson() should not be called. Use Supabase people table with user_id.');
        throw new Error('savePerson is deprecated - use Supabase people table');
    }

    // DEPRECATED: Use Supabase people table with userId filter
    async deletePerson(personId) {
        logger.warn('DEPRECATED: deletePerson() should not be called. Use Supabase people table with user_id filter.');
        throw new Error('deletePerson is deprecated - use Supabase people table');
    }

    // DEPRECATED: Use Supabase people table with userId filter
    async updatePerson(personId, updates) {
        logger.warn('DEPRECATED: updatePerson() should not be called. Use Supabase people table with user_id filter.');
        throw new Error('updatePerson is deprecated - use Supabase people table');
    }

    // DEPRECATED
    async getPersonContext(personId) {
        logger.warn('DEPRECATED: getPersonContext() from simpleDataStore. Use chatHistory service with userId.');
        return null;
    }
}

// Export singleton instance
const dataStore = new SimpleDataStore();

module.exports = dataStore;
