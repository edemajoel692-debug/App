# 🇺🇬 J&G – Uganda's Messenger

**Full-stack messaging app** — Node.js backend + real-time Socket.io + Africa's Talking SMS OTP

---

## ✅ Features Included

| Feature | Status |
|---|---|
| 📱 Real SMS OTP via Africa's Talking (+256) | ✅ Ready |
| 💬 Real-time messaging (Socket.io) | ✅ Ready |
| 📷 Photo, video, audio, document sharing | ✅ Ready |
| 🎙️ Voice notes | ✅ Ready |
| 📍 Location sharing | ✅ Ready |
| 🗺️ Live location map | ✅ Ready |
| 📸 Status (stays **7 DAYS**) | ✅ Ready |
| 📞 Voice & video calls | ✅ Ready |
| 👥 Group chats | ✅ Ready |
| ✓✓ Read receipts + delivery ticks | ✅ Ready |
| ⌨️ Typing indicators | ✅ Ready |
| ↩️ Reply to messages | ✅ Ready |
| 😊 Emoji reactions | ✅ Ready |
| ⭐ Starred messages | ✅ UI Ready |
| 🗑️ Delete messages (for everyone) | ✅ Ready |
| ✏️ Edit messages | ✅ Ready |
| 📦 Archived chats | ✅ UI Ready |
| 🔔 Push notifications (via Firebase) | 🔧 Config needed |
| 💰 Mobile Money (MTN MoMo, Airtel) | 🔧 Future phase |
| 📲 PWA (installable on Android) | ✅ Ready |

---

## 🚀 How to Deploy (Step by Step)

### STEP 1 — Get your free Africa's Talking account (REQUIRED for real SMS)

1. Go to **https://africastalking.com** and sign up FREE
2. Go to **Sandbox** to test for free, OR **Live** for real SMS
3. Get your **API Key** from the dashboard
4. Your **username** is the name you registered with (or "sandbox" for testing)

### STEP 2 — Set up the project on your computer

```bash
# Make sure Node.js 18+ is installed: https://nodejs.org
node --version   # should show v18 or higher

# Go into backend folder
cd jg-app/backend

# Install all dependencies
npm install

# Copy the environment file
cp .env.example .env
```

### STEP 3 — Configure your .env file

Open `.env` in any text editor and fill in:

```env
PORT=3000
JWT_SECRET=any-long-random-string-put-anything-here-make-it-long-123456789

# Your Africa's Talking credentials:
AT_USERNAME=your_username_here
AT_API_KEY=your_api_key_here
AT_FROM=JGAPP
AT_SANDBOX=false   # change to false when going live

BASE_URL=https://your-domain.com
ALLOWED_ORIGINS=https://your-domain.com
```

### STEP 4 — Test locally first

```bash
cd jg-app/backend
npm start
```

Open **http://localhost:3000** in your browser. You should see J&G!

**For testing OTP locally:**
- Set `AT_SANDBOX=true` in .env
- The OTP code will appear on screen (dev mode hint)

### STEP 5 — Deploy to the internet (choose one)

#### Option A: Railway (EASIEST — FREE to start) ⭐ Recommended
1. Go to **https://railway.app** and sign up with GitHub
2. Click "New Project" → "Deploy from GitHub repo"
3. Upload the `jg-app` folder to GitHub first
4. Add your environment variables in Railway dashboard
5. Your app gets a URL like `https://jg-app-production.up.railway.app`
6. ✅ Done! Ugandans can now access it.

#### Option B: Render (also FREE)
1. Go to **https://render.com**
2. "New" → "Web Service" → connect GitHub
3. Set build command: `cd backend && npm install`
4. Set start command: `cd backend && node server.js`
5. Add environment variables
6. ✅ Deploy!

#### Option C: DigitalOcean VPS (~$6/month for best performance)
```bash
# On your VPS (Ubuntu):
sudo apt update && sudo apt install -y nodejs npm nginx

# Upload files, then:
cd jg-app/backend
npm install
npm install -g pm2
pm2 start server.js --name jg-app
pm2 save
pm2 startup

# Set up nginx to proxy port 3000
# Add SSL with: sudo certbot --nginx -d yourdomain.com
```

---

## 📱 Getting it on Android (Google Play or direct install)

### Option 1: PWA (Easiest — no Play Store needed!)
Since J&G is already a PWA (Progressive Web App):
1. Deploy to the internet (step 5 above)
2. Open the URL on Android Chrome
3. Chrome shows "Add to Home Screen" automatically
4. Users install it just like a real app — **icon on home screen, no Play Store needed!**

### Option 2: Google Play Store ($25 one-time fee)
1. Create account at **https://play.google.com/console**
2. Pay $25 one-time developer fee
3. Use **PWABuilder** (https://www.pwabuilder.com) to wrap J&G into an APK
4. Submit to Play Store (takes 3-7 days for review)

### Option 3: Direct APK Download
1. Use PWABuilder or Bubblewrap to generate APK
2. Host the APK file on your website
3. Ugandans download and install directly (no Play Store)
4. Share via WhatsApp, Telegram, etc.

---

## 🔧 Adding Real Push Notifications

1. Create Firebase project at **https://console.firebase.google.com**
2. Enable Cloud Messaging
3. Add Firebase SDK to the frontend
4. Add service worker for background notifications

---

## 💰 How to Make Money with J&G

1. **Business accounts** — businesses pay monthly (50,000 UGX/month)
2. **J&G Pay** — integrate MTN MoMo API and Airtel Money API
3. **Promoted status** — brands pay to appear in status feed
4. **Premium features** — larger groups, more storage

---

## 📞 Uganda Tech Support Contacts

| Service | Link | Purpose |
|---|---|---|
| Africa's Talking | africastalking.com | SMS OTP for Uganda numbers |
| NITA-U | nita.go.ug | Data protection registration |
| URSB | ursb.go.ug | Company registration |
| MTN MoMo API | momodeveloper.mtn.com | Mobile money |
| Airtel Money API | developers.airtel.africa | Airtel payments |
| Railway | railway.app | Free hosting |

---

## 🏗️ Project Structure

```
jg-app/
├── backend/
│   ├── server.js          ← Main server (Express + Socket.io)
│   ├── package.json       ← Dependencies
│   ├── .env.example       ← Environment template (copy to .env)
│   └── uploads/           ← Media uploads stored here
└── frontend/
    └── public/
        ├── index.html     ← Complete app (single file)
        └── manifest.json  ← PWA manifest
```

---

## ⚠️ For Production: Replace In-Memory DB

The current server uses in-memory storage (data resets on restart).
For production, add a real database:

### MongoDB (Free tier on Atlas):
```bash
npm install mongoose
```

### PostgreSQL (recommended):
```bash
npm install pg
```

Contact a developer to add persistent database support.

---

*J&G — Built for Uganda 🇺🇬 — All rights reserved*
