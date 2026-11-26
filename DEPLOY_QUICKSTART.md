# Fast launch / जल्दी चालू करें

## A) अपने Windows laptop पर (2 मिनट)
1. Node.js 20+ install करें (nodejs.org)।
2. ZIP extract करें → `start.bat` पर double-click।
   (यह `.env` + random secret बनाता है, `npm install` चलाता है, Admin page खोलता है।)
3. Admin page पर अपना username + 12+ अक्षर का password बनाएँ। Done.

Linux/Mac: `./start.sh`

## B) Internet पर (Render.com)
1. folder को GitHub repo में push करें।
2. Render → New → Blueprint → repo चुनें (`render.yaml` अपने-आप पढ़ा जाएगा)।
3. Deploy के बाद `https://<name>.onrender.com/admin` खोलकर Admin बनाएँ।
   Persistent disk के बिना SQLite data restart पर मिट जाएगा — इसलिए Starter plan चाहिए।

Docker: `docker build -t dci . && docker run -p 3000:3000 -v dci-data:/data -e SESSION_SECRET=<32+ random chars> dci`

## इस version में जोड़ा गया
- Production में कमज़ोर/missing SESSION_SECRET पर server शुरू ही नहीं होता
- `/healthz` health-check, `DATA_DIR` (persistent disk) support
- Student अपने Receipt और Certificate PDF खुद download कर सकता है (सिर्फ़ अपने)
- Inactive student login नहीं कर सकता
- Public site पर WhatsApp button (Admin → Website में WhatsApp नंबर भरें), SEO meta, favicon
- Unknown `/api/...` पर JSON 404

## Launch से पहले ज़रूर करें
- Admin → Website में institute का नाम, पता, फोन, कोर्स fees भरें
- HTTPS (Render देता है), नियमित backup (`data/institute.sqlite`)
- Hindi PDF के लिए Devanagari font embed करना बाकी है (अभी PDFs में English text सही है)
- Razorpay online payment अभी बंद है; manual fee entry चालू है
