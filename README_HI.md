# Dream Computer Institute – Complete Management System

यह HTML-only static website नहीं है। यह **Node.js + Express + SQLite backend** वाला पूरा project है। सभी source files ZIP में शामिल हैं। Database पहली बार चलाने पर अपने आप बनता है।

## शामिल सुविधाएँ

1. Public institute website (Hindi + English starter)
2. First-run Admin Setup और सुरक्षित Admin Login (bcrypt password hash)
3. Student Registration, automatic Student ID (`DCI00001` आदि) और student login
4. Student Portal: profile, fee payment history, attendance, certificate list
5. Fee collection: Cash / UPI / Bank Transfer / Card / Other entry
6. PDF Fee Receipt generation
7. Attendance: date-wise Present / Absent / Leave
8. Certificate Generator, Admin PDF upload और Student PDF download
9. Monthly income, expenses और net profit/loss report
10. Daily expense entry (केवल 8 तय categories), date/category/note
11. Student Registration Form PDF (Admin/Student download)
12. Course and fee management
13. Enquiry records
13. Optional Razorpay integration can be added/configured separately after payment gateway onboarding

## कैसे चलाएँ (Windows / Laptop)

1. Node.js 20 या नया version install करें।
2. ZIP extract करें।
3. Project folder में terminal / command prompt खोलें।
4. `.env.example` की copy बनाकर उसका नाम `.env` रखें।
5. `.env` में `SESSION_SECRET` को लंबे random secret से बदलें।
6. Commands चलाएँ:

   ```bash
   npm install
   npm start
   ```

7. Browser में खोलें:
   - Website: `http://localhost:3000`
   - Admin: `http://localhost:3000/admin`
   - Student Portal: `http://localhost:3000/student`

8. पहली बार Admin पेज खोलने पर अपना username और कम से कम 12 अक्षर का password बनाएँ। Password किसी के साथ साझा न करें।

## Admin से काम कैसे करें

- Students tab: student register करें। Student ID generate होगी। Login के लिए आपने जो password बनाया है वह विद्यार्थी को सुरक्षित तरीके से दें।
- Courses: courses add करें और fees सेट करें।
- Attendance: तारीख चुनें, Present / Absent / Leave लगाएँ और Save करें।
- Fee Collection: student चुनें, amount और payment method डालें। Save होने पर PDF receipt link मिलेगा।
- Monthly P&L: daily expense दर्ज करें, महीना चुनें, Income, Expenses और Net Profit/Loss देखें।
- Certificates: student और course चुनकर certificate generate करें; issued certificate के सामने अपना PDF upload भी कर सकते हैं। Student Portal से उसी PDF को download कर सकता है।
- Student Registration Form: Students सूची में Registration PDF लिंक है; Student Portal में भी Registration Form PDF download बटन है।
- Daily Expense: केवल बिजली बिल, इंटरनेट बिल, कंप्यूटर रिपेयरिंग, कर्मचारी की सैलरी, दुकान / संस्थान का किराया, स्टेशनरी, मार्केटिंग और अन्य खर्च categories उपलब्ध हैं।
- Website: institute name, address, phone, email, WhatsApp और about details बदलें।

## जरूरी सावधानियाँ

- **Monthly profit/loss** इस system में दर्ज paid fee collections minus entered expenses से निकलेगा। सही report के लिए हर income और expense समय पर दर्ज करें। यह audited accounting, tax filing या statutory books का विकल्प नहीं है।
- Receipt और certificate PDFs अभी standard Helvetica font में बनते हैं; Hindi glyphs हर PDF viewer में सही न दिखें। Production में Hindi-supporting font embed करना चाहिए।
- Student login credentials सुरक्षित रूप से दें; student passwords को Admin panel में बाद में देखना संभव नहीं है।
- Local SQLite file `data/institute.sqlite` में records रखती है। इसका नियमित backup लें।
- इसे public internet पर चलाने से पहले HTTPS, persistent production session store, backups, firewall, monitoring, CSRF protection, audit log, role/access review और security testing लगवाएँ।
- Default Express session MemoryStore केवल local testing के लिए है; production में Redis/SQLite-compatible persistent session store लगाएँ।
- Razorpay payments इस build में अभी activate नहीं हैं। Payment gateway के लिए authorized institute owner का verified merchant account, KYC, API keys, webhook verification, refund workflow और gateway testing जरूरी है। Secret key कभी browser code या chat में न डालें। Payment account/KYC का काम अभिभावक या authorized institute operator की मदद से करें।
- अभी manual fee entry और accounting records काम करते हैं। Razorpay checkout route इस version में intentionally enable नहीं किया गया है ताकि बिना verified account/keys के payment को active या successful न दिखाया जाए।
- इसे hosting पर deploy करने और production-ready security configuration के लिए developer की मदद लें।

## नए Premium अपडेट (10-11-2026)
- Course Management में Course Details PDF अपलोड/बदल सकते हैं। Course list में **Full Details** पर PDF खुलेगी और संबंधित विद्यार्थी के Student Portal में भी Course Full Details PDF दिखेगी।
- Certificate सेक्शन में **Upload Common Certificate PDF** से एक institute PDF अपलोड करें। वही PDF सभी लॉगिन किए हुए विद्यार्थियों के पोर्टल में दिखेगी। यह shared PDF अपने-आप हर विद्यार्थी का नाम/ID उसमें नहीं लिखती; PDF में नाम/ID पहले से शामिल करना हो तो अलग-अलग personalized PDFs की जरूरत होगी।
- Admin के **Notifications** सेक्शन से सभी विद्यार्थियों को नोटिस भेजें। नोटिस Student Portal के Notifications Inbox में सेव होगा और पोर्टल खुला होने पर लगभग 20 सेकंड में अपडेट होगा। Browser Alerts की अनुमति देने पर पोर्टल खुला रहने के दौरान browser notification भी दिखेगा। यह पूर्ण background push/SMS/WhatsApp सेवा नहीं है।
- Admin UI में हल्की 3D hover/float animation जोड़ी गई है; reduced-motion सेटिंग का सम्मान होता है।
