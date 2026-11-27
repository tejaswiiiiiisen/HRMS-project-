const sanitizeObject = (obj) => {
    if (obj && typeof obj === 'object') {
        for (const key in obj) {
            if (Object.prototype.hasOwnProperty.call(obj, key)) {
                if (key.startsWith('$') || key.includes('.')) {
                    delete obj[key];
                } else if (typeof obj[key] === 'object') {
                    sanitizeObject(obj[key]);
                }
            }
        }
    }
};

const mongoSanitize = () => {
    return (req, res, next) => {
        sanitizeObject(req.body);
        sanitizeObject(req.params);
        if (req.query) {
            sanitizeObject(req.query);
        }
        next();
    };
};

module.exports = { mongoSanitize };
