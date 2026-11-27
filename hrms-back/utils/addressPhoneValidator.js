const { parsePhoneNumberFromString } = require('libphonenumber-js');

/**
 * Country-specific postal code validation patterns.
 * Extensible — add new countries by inserting { countryCode: regex }.
 */
const POSTAL_CODE_PATTERNS = {
    IN: { regex: /^[1-9][0-9]{5}$/, label: 'India (6 digits, cannot start with 0)' },
    US: { regex: /^\d{5}(-\d{4})?$/, label: 'USA (5 digits or ZIP+4)' },
    CA: { regex: /^[A-Za-z]\d[A-Za-z]\s?\d[A-Za-z]\d$/, label: 'Canada (A1A 1A1)' },
    GB: { regex: /^[A-Za-z]{1,2}\d[A-Za-z\d]?\s?\d[A-Za-z]{2}$/, label: 'UK (e.g., SW1A 1AA)' },
    AU: { regex: /^\d{4}$/, label: 'Australia (4 digits)' },
    DE: { regex: /^\d{5}$/, label: 'Germany (5 digits)' },
    FR: { regex: /^\d{5}$/, label: 'France (5 digits)' },
    JP: { regex: /^\d{3}-?\d{4}$/, label: 'Japan (NNN-NNNN)' },
    AE: { regex: /^[0-9]{5,6}$/, label: 'UAE (5–6 digits)' },
    BR: { regex: /^\d{5}-?\d{3}$/, label: 'Brazil (NNNNN-NNN)' },
    CN: { regex: /^\d{6}$/, label: 'China (6 digits)' },
    RU: { regex: /^\d{6}$/, label: 'Russia (6 digits)' },
    ZA: { regex: /^\d{4}$/, label: 'South Africa (4 digits)' },
    SG: { regex: /^\d{6}$/, label: 'Singapore (6 digits)' },
    NZ: { regex: /^\d{4}$/, label: 'New Zealand (4 digits)' },
};

/**
 * Validates a phone number using libphonenumber-js.
 * @param {string} phone - The phone number string (can be E.164 or national format)
 * @param {string} [countryCode] - ISO 3166-1 alpha-2 country code (e.g., 'IN', 'US')
 * @returns {{ valid: boolean, e164: string|null, error: string|null }}
 */
function validatePhoneNumber(phone, countryCode) {
    if (!phone || typeof phone !== 'string' || phone.trim() === '') {
        return { valid: false, e164: null, error: 'Phone number is required' };
    }

    try {
        const parsed = parsePhoneNumberFromString(phone.trim(), countryCode || undefined);

        if (!parsed) {
            return { valid: false, e164: null, error: 'Please enter a valid phone number' };
        }

        if (!parsed.isValid()) {
            return { valid: false, e164: null, error: 'Please enter a valid phone number for the selected country' };
        }

        return { valid: true, e164: parsed.format('E.164'), error: null };
    } catch (err) {
        return { valid: false, e164: null, error: 'Please enter a valid phone number' };
    }
}

/**
 * Validates a postal/ZIP code based on the selected country.
 * @param {string} postalCode - The postal code to validate
 * @param {string} countryCode - ISO 3166-1 alpha-2 country code
 * @returns {{ valid: boolean, error: string|null }}
 */
function validatePostalCode(postalCode, countryCode) {
    if (!postalCode || typeof postalCode !== 'string' || postalCode.trim() === '') {
        return { valid: false, error: 'Postal code is required' };
    }

    const trimmed = postalCode.trim();
    const pattern = POSTAL_CODE_PATTERNS[countryCode];

    // If no specific pattern exists for the country, accept any non-empty alphanumeric string
    if (!pattern) {
        if (/^[A-Za-z0-9\s\-]{2,15}$/.test(trimmed)) {
            return { valid: true, error: null };
        }
        return { valid: false, error: 'Please enter a valid postal code' };
    }

    if (!pattern.regex.test(trimmed)) {
        return { valid: false, error: `Please enter a valid postal code for the selected country` };
    }

    return { valid: true, error: null };
}

/**
 * List of country codes where the "District" field is commonly used.
 */
const DISTRICT_COUNTRIES = ['IN', 'BD', 'NP', 'LK', 'PK', 'MM', 'VN', 'TH', 'ID', 'PH', 'CN'];

module.exports = {
    validatePhoneNumber,
    validatePostalCode,
    POSTAL_CODE_PATTERNS,
    DISTRICT_COUNTRIES,
};
