# SERVER SETUP — पूरा Server यहीं मौजूद है (कुछ add करने की ज़रूरत नहीं)

> **एक लाइन में जवाब:** हाँ, इस project में server **पहले से है**। यह HTML-only website नहीं है — इसमें पूरा **Node.js + Express + SQLite backend server** है (`server.js`, 360+ lines, 40 से ज़्यादा API routes)। कोई अलग server / PHP / MySQL server add करने की ज़रूरत नहीं है। आपको बस इसे चलाना (host करना) है।

---

## 1. Server कहाँ है? (File map)

| File | काम |
|---|---|
| `server.js` | **मुख्य server** — Express app, सारे API routes, PDF generator, session, security |
| `public/` | Website + Admin panel + Student portal के frontend pages |
| `data/institute.sqlite` | Database (पहली बार चलाने पर अपने-आप बनता है) |
| `data/certificates/` | Admin द्वारा upload किए गए certificate PDF |
| `package.json` | Dependencies + `npm start` (= `node server.js`) |
| `.env` | Port, session secret, environment (`.env.example` से बनता है) |
| `render.yaml` / `Dockerfile` / `start.sh` / `start.bat` | Deployment के ready files |

### Server के अंदर क्या-क्या है
- **Port:** default `3000` (`PORT` env से बदल सकते हैं)
- **Database:** SQLite (better-sqlite3) — 8 tables: users, students, courses, attendance, payments, expenses, settings, enquiries, certificates + sessions
- **Login:** bcrypt password hash + server-side session cookie (HttpOnly, SameSite=strict)
- **Session store:** SQLite में persistent (server restart पर login नहीं टूटता)
- **PDF:** pdfkit — Registration Form, Fee Receipt, Certificate (3 अलग generators)
- **Security:** helmet, rate-limit (15 मिनट में 12 attempts), input sanitisation, role check (admin/student), `/healthz` health-check, weak `SESSION_SECRET` पर production में server शुरू ही नहीं होता
- **Graceful shutdown:** SIGTERM / SIGINT पर DB साफ़ बंद होता है (hosting restart पर data सुरक्षित)

### Routes (server के URLs)
| URL | क्या है | Login |
|---|---|---|
| `/` | Public institute website (courses, enquiry form) | ❌ |
| `/admin` | Admin panel (Dashboard, Students, Courses, Fees, Attendance, P&L, Certificates, Enquiries) | ✅ Admin |
| `/student` | Student portal (profile, receipts, attendance, certificates) | ✅ Student |
| `/healthz` | Server health check → `{"ok":true}` | ❌ |
| `/api/...` | 40+ JSON API endpoints | role-based |

---

## 2. चलाने के 3 तरीके (कोई एक चुनें)

### A) अपने Laptop / PC पर (2 मिनट)
1. Node.js 20+ install करें → nodejs.org
2. ZIP extract करें
3. **Windows:** `start.bat` पर double-click — **Linux/Mac:** `./start.sh`
4. Browser: `http://localhost:3000/admin` → पहली बार Admin username + 12+ अक्षर का password बनाएँ

*(Manual: `npm install` फिर `npm start`)*

### B) Internet पर Live करना — Render.com (सबसे आसान, free से शुरू)
1. इस folder को GitHub repo में push करें
2. Render → **New → Blueprint** → अपना repo चुनें (`render.yaml` अपने-आप पढ़ लिया जाएगा)
3. Deploy के बाद `https://<your-name>.onrender.com/admin` खोलें → Admin बनाएँ
4. **ज़रूरी:** SQLite के लिए persistent disk चाहिए, इसलिए Render का **Starter plan** लें (free plan पर restart होने से data मिट जाता है)। `render.yaml` में disk पहले से `/var/data` पर सेट है।

### C) अपने VPS / Hostinger / DigitalOcean पर (full control)
```bash
# 1) server पर Node 20 + git install
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash - && sudo apt install -y nodejs

# 2) project upload करें, फिर
cd dream_computer_institute_full_system
npm install --omit=dev

# 3) .env बनाएँ
cp .env.example .env
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"   # यह secret .env के SESSION_SECRET में डालें
# NODE_ENV=production, PORT=3000, DATA_DIR=/var/data/dci  भी सेट करें

# 4) हमेशा चलता रहे (PM2)
sudo npm i -g pm2
pm2 start server.js --name dci && pm2 save && pm2 startup
```
**Nginx + free HTTPS (domain जोड़ने के बाद):**
```nginx
server {
  server_name yourdomain.com;
  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
```
`sudo certbot --nginx -d yourdomain.com` → HTTPS free।
⚠️ HTTPS (production) में cookie `secure` होती है, इसलिए **http://IP:3000 पर login नहीं होगा** — domain + HTTPS ज़रूरी है।

### D) Docker (कहीं भी)
```bash
docker build -t dci .
docker run -d -p 3000:3000 -v dci-data:/data \
  -e SESSION_SECRET=<32+ random chars> -e NODE_ENV=production dci
```

---

## 3. `.env` — server की settings
```env
PORT=3000
NODE_ENV=production          # live server पर production
SESSION_SECRET=<48+ random characters>   # production में 32 से कम हो तो server शुरू नहीं होगा
BASE_URL=https://yourdomain.com
DATA_DIR=/var/data           # database कहाँ रखें (persistent disk)
RAZORPAY_KEY_ID=             # optional, अभी खाली रखें
RAZORPAY_KEY_SECRET=
```

---

## 4. Live जाने से पहले checklist
- [ ] `SESSION_SECRET` बदला (32+ random अक्षर)
- [ ] `NODE_ENV=production` + HTTPS domain
- [ ] Admin → Website tab में institute का नाम, पता, फोन, WhatsApp, about भरें
- [ ] Courses और उनकी fees डालें
- [ ] पहला Admin account बना लिया (username याद रखें)
- [ ] Database backup: `data/institute.sqlite` (+ `-wal`, `-shm`) रोज़ copy करें → cron: `0 2 * * * cp /var/data/dci/institute.sqlite* /backup/`
- [ ] Restore test: backup file वापस `DATA_DIR` में रखें और server restart करें

---

## 5. Server सही चल रहा है या नहीं — जाँच
```bash
curl http://localhost:3000/healthz          # {"ok":true} आना चाहिए
pm2 logs dci                                # "Dream Computer Institute running on http://localhost:3000"
```
Common problems:
| दिक़्क़त | कारण / हल |
|---|---|
| `FATAL: production में कम से कम 32 अक्षर का SESSION_SECRET` | `.env` में secret छोटा है → 48 random अक्षर डालें |
| Login के बाद तुरंत logout | HTTPS के बिना production चला रहे हैं → domain + HTTPS लगाएँ |
| Restart पर data गायब | `DATA_DIR` persistent disk पर नहीं है |
| `better-sqlite3` install error | Node version 20/22 रखें, फिर `npm rebuild better-sqlite3` |
| Port already in use | `PORT=3001 npm start` या पुराना process बंद करें |

---

## 6. अभी बाकी (optional, बाद में कर सकते हैं)
- PDFs में **Devanagari (Hindi) font embed** करना — अभी PDF का text English में सही आता है
- **Razorpay** online payment — verified merchant account + KYC + webhook के बाद ही चालू करें (manual fee entry अभी चालू है)
- Admin panel का UI आपके भेजे design (sidebar + certificate cards) जैसा बनाना — अभी functional tabs UI है, काम पूरा वही करता है
