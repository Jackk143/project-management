import {
    updateProfile, changePassword,
    registerUser,
    loginUser,
    refreshAccessToken as refreshAccessTokenService,
    logoutUser as logoutUserService
} from "../services/auth.service.js";

const cookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: process.env.NODE_ENV === "production" ? "none" : "lax"
};

const register = async (req, res) => {
    try {
        const { username, email, password, name } = req.body;

        if (!username || !email || !password || !name) {
            return res.status(400).json({
                success: false,
                message: "All fields are required"
            });
        }

        const user = await registerUser({
            username,
            email,
            password,
            name,
            otp: req.body.otp
        }, req.ip);
        if (user.verificationRequired) {
            return res.status(202).json({ success: true, data: user });
        }

        return res.status(201).json({
            success: true,
            message: "User registered successfully",
            data: user
        });

    } catch (error) {
        return res.status(error.statusCode || 400).json({
            success: false,
            message: error.message
        });
    }
};


const login = async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                success: false,
                message: "Email and password are required"
            });
        }

        const result = await loginUser({
            email,
            password
        });

        res.cookie("accessToken", result.accessToken, {
            ...cookieOptions,
            maxAge: 24 * 60 * 60 * 1000 // 1 day, matches JWT_EXPIRES_IN default
        });
        res.cookie("refreshToken", result.refreshToken, {
            ...cookieOptions,
            maxAge: 10 * 24 * 60 * 60 * 1000 // 10 days, matches REFRESH_TOKEN_EXPIRES_IN default
        });

        return res.status(200).json({
            success: true,
            message: "Login successful",
            data: {
                user: result.user
            }
        });

    } catch (error) {
        return res.status(401).json({
            success: false,
            message: error.message
        });
    }
};


const refreshAccessToken = async (req, res) => {
    try {
        const incomingRefreshToken = req.cookies?.refreshToken;

        const { accessToken, refreshToken } = await refreshAccessTokenService(
            incomingRefreshToken
        );

        res.cookie("accessToken", accessToken, {
            ...cookieOptions,
            maxAge: 24 * 60 * 60 * 1000
        });
        res.cookie("refreshToken", refreshToken, {
            ...cookieOptions,
            maxAge: 10 * 24 * 60 * 60 * 1000
        });

        return res.status(200).json({
            success: true,
            message: "Access token refreshed"
        });

    } catch (error) {
        return res.status(401).json({
            success: false,
            message: error.message
        });
    }
};




const getCurrentUser = async (req, res) => {
    return res.status(200).json({
        success: true,
        data: {
            user: req.user
        }
    });
};

const logout = async (req, res) => {
    // req.user is set by verifyJWT, now required on this route (see routes file)
    await logoutUserService(req.user._id);

    res.clearCookie("accessToken", cookieOptions);
    res.clearCookie("refreshToken", cookieOptions);

    return res.status(200).json({
        success: true,
        message: "Logout successful"
    });
};

export async function editProfile(req, res) {
    try {
        const user = await updateProfile(req.user._id, req.body);
        res.json({ success: true, data: { user } });
    } catch (error) {
        if (error.code === 11000) return res.status(409).json({ message: "Username already taken" });
        res.status(400).json({ message: error.message });
    }
}

export async function editPassword(req, res) {
    try {
        await changePassword(req.user._id, req.body);
        res.clearCookie("accessToken", cookieOptions);
        res.clearCookie("refreshToken", cookieOptions);
        res.json({ success: true });
    } catch (error) {
        res.status(400).json({ message: error.message });
    }
}

export { register, login, getCurrentUser, logout, refreshAccessToken };
