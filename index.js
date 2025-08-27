const express = require('express');
const axios = require('axios');
const dotenv = require('dotenv');

const app = express();
const PORT = 4001;

dotenv.config();

// Root route - serve basic login page
app.get('/', (req, res) => {
    const { error } = req.query;
    let errorMessage = '';
    
    if (error) {
        switch (error) {
            case 'no_code':
                errorMessage = '<p style="color: red;">Error: No code received from GitHub.</p>';
                break;
            case 'no_token':
                errorMessage = '<p style="color: red;">Error: Could not get access token.</p>';
                break;
            case 'oauth_failed':
                errorMessage = '<p style="color: red;">Error: OAuth process failed. Please try again.</p>';
                break;
            default:
                errorMessage = '<p style="color: red;">An unknown error occurred.</p>';
        }
    }

    res.send(`
        <html>
        <head><title>GitHub OAuth</title></head>
        <body>
            <h1>GitHub OAuth</h1>
            <p>Click to login:</p>
            ${errorMessage}
            <a href="/auth/github">Login with GitHub</a>
        </body>
        </html>
    `);
});

// GitHub OAuth initiation
app.get('/auth/github', (req, res) => {
    const redirectUri = 'http://localhost:4001/auth/github/callback';
    const clientId = process.env.GITHUB_CLIENT_ID;
    const url = `https://github.com/login/oauth/authorize?client_id=${clientId}&redirect_uri=${redirectUri}&scope=user:email`;
    res.redirect(url);
});

// GitHub OAuth callback
app.get('/auth/github/callback', async (req, res) => {
    try {
        const code = req.query.code;
        
        if (!code) {
            return res.redirect('/?error=no_code');
        }

        // Exchange code for access token
        const tokenRes = await axios.post(
            "https://github.com/login/oauth/access_token",
            {
                client_id: process.env.GITHUB_CLIENT_ID,
                client_secret: process.env.GITHUB_CLIENT_SECRET,
                code,
            },
            {
                headers: {
                    Accept: "application/json",
                },
            }
        );

        const accessToken = tokenRes.data.access_token;
        
        if (!accessToken) {
            return res.redirect('/?error=no_token');
        }

        // Get user data
        const userRes = await axios.get('https://api.github.com/user', {
            headers: { Authorization: `Bearer ${accessToken}` },
        });

        // Get user emails
        const emailRes = await axios.get('https://api.github.com/user/emails', {
            headers: { Authorization: `Bearer ${accessToken}` },
        });

        const email = emailRes.data.find((e) => e.primary && e.verified)?.email;

        console.log('✅ GitHub user:', {
            id: userRes.data.id,
            name: userRes.data.name,
            login: userRes.data.login,
            email,
            avatar_url: userRes.data.avatar_url,
        });

        // Redirect to success page with user data
        res.redirect(`/success?name=${encodeURIComponent(userRes.data.name || userRes.data.login)}&email=${encodeURIComponent(email || 'No email')}&login=${encodeURIComponent(userRes.data.login)}`);
    } catch (error) {
        console.error('❌ OAuth error:', error.response?.data || error.message);
        res.redirect('/?error=oauth_failed');
    }
});

// Success page
app.get('/success', (req, res) => {
    const { name, email, login } = req.query;
    
    res.send(`
        <!DOCTYPE html>
        <html>
        <head>
            <title>GitHub OAuth - Success</title>
            <style>
                body { font-family: Arial, sans-serif; max-width: 500px; margin: 100px auto; padding: 20px; }
                .success { background: #d4edda; padding: 15px; border-radius: 5px; margin: 20px 0; }
                .info { background: #f8f9fa; padding: 10px; border-left: 4px solid #007bff; margin: 10px 0; }
                .btn { background: #6c757d; color: white; padding: 8px 15px; text-decoration: none; border-radius: 3px; }
            </style>
        </head>
        <body>
            <h1>Authentication Successful!</h1>
            <div class="success">
                <strong>✅ Successfully authenticated with GitHub!</strong>
            </div>
            
            <h3>Your Information:</h3>
            <div class="info"><strong>Name:</strong> ${name || 'Not provided'}</div>
            <div class="info"><strong>Username:</strong> ${login || 'Not provided'}</div>
            <div class="info"><strong>Email:</strong> ${email || 'Not provided'}</div>
            
            <p><em>Check your server console for complete user details.</em></p>
            <a href="/" class="btn">← Back to Home</a>
        </body>
        </html>
    `);
});

// Error handling middleware
app.use((err, req, res, next) => {
    console.error(err.stack);
    res.status(500).send('Something broke!');
});

app.listen(PORT, () => {
    console.log(`🚀 Backend running at http://localhost:${PORT}`);
    console.log(`📱 Visit http://localhost:${PORT} to test GitHub OAuth`);
});