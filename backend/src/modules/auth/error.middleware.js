function errorHandler(err, req, res, next) {
    console.error('Application error:', err);

    if (res.headersSent) {
        return next(err);
    }

    return res.status(500).json({
        status: 'error',
        message: 'An unexpected error occurred.'
    });
}

module.exports = errorHandler;