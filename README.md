# 🏡 L'atrium Circle — Investment Analysis

## Deploying to Vercel (step by step)

### Step 1 — GitHub

1. Go to github.com and create a new repository
2. Click **"uploading an existing file"**
3. Open the `realestate-vite` folder on your computer
4. Select ALL files inside it (Cmd+A or Ctrl+A) — you should see:
   - index.html
   - package.json
   - vite.config.js
   - vercel.json
   - .gitignore
   - src/ folder
5. Drag all of them into the GitHub upload area
6. Click **"Commit changes"**

✅ You should now see `package.json` at the TOP LEVEL of your repo (not inside any folder)

---

### Step 2 — Vercel

1. Go to vercel.com → "Add New Project"
2. Import your GitHub repository
3. Vercel will auto-detect it as a **Vite** project
4. Leave all settings as default — do NOT set a Root Directory
5. Click **"Deploy"**

✅ Done! You'll get a live URL to share.

---

## Running locally

```bash
npm install
npm run dev
```

Then open http://localhost:5173
