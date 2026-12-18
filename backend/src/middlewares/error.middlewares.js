const errorHandler = (err, req, res, next) => {
    if (!err.statusCode) console.error("Request failed", err.name, err.code);

    const statusCode = err.statusCode || (err.name === "CastError" ? 400 : 500);
    const message = statusCode >= 500 ? "Service unavailable" : err.message;

    return res.status(statusCode).json({
        success: false,
        message
    });
};

export { errorHandler };
