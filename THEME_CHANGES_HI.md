# Naya Theme — kya-kya badla (v3)

Aapne kaha tha "theme kuch change hi nahi hai". Aapke bheje design screenshots ke hisaab se **poora theme dobara banaya gaya hai**. Neeche exact list hai — kahan jaakar dekhein.

## 1. Admin Panel (`http://localhost:3000/admin`) — poori tarah naya
**Pehle:** safed header + neeche chhote tabs (Website / Students / Courses...) — bilkul purana look.
**Ab:** aapke screenshot jaisa dashboard:
- **Left me dark navy sidebar** — logo card, menu items icon ke saath: Dashboard, Student Management, Course Management, Fees Management, Attendance, Certificate, Daily Expense, Enquiries, Website Settings, aur neeche Login se pehle **Logout** (laal).
- **Top gradient header bar** — "Admin / Super Admin", search box ("Search anything..."), notification bell, avatar.
- **"Welcome Back, Admin!" gradient hero banner** + aaj ki date card.
- **4 rangeen stat cards** — Total Students, Total Courses, Total Fees (This Month), Total Profit (This Month).
- **Income vs Expense chart** (SVG, blue line + orange dashed, gradient fill) — Fees collect karte hi plot dikhne lagega.
- **Quick Actions** — 6 rangeen tiles: Add Student, Add Course, Collect Fees, Mark Attendance, Generate Certificate, Add Expense.
- **Profit & Loss card** + latest students table.
- Login/Setup page bhi naya — gradient background, white card.

## 2. Public Website (`http://localhost:3000`) — naya
Gradient hero, kicker pill, gradient heading, 3 course cards (neeche rangeen border), admission form, naya footer.

## 3. Teen PDF — poore naye design (aapke screenshot jaisa)
| PDF | Naya kya |
|---|---|
| **Student Registration Form** | Navy header band with logo + tagline, blue "STUDENT REGISTRATION FORM" strip, grey section headers, Photo (Attach Here) dashed box, gold institute seal, signature lines |
| **Fees Receipt** | Receipt No + Date row, Student Details table, navy **Particulars / Amount** table with Course Fees + Registration Charges + **Total Amount**, Payment Details (Mode / Transaction ID / Date), **tilted green PAID stamp**, gold seal, signature |
| **Certificate** | Cream background, double gold border, gold **"Certificate of Completion"** banner, gold **medal badge**, name with gold underline, course in blue, seal + Director signature + date |

## 4. Naye features jo isi build me jode
- **Registration Charges** field (Fees form me) → receipt me Course Fees aur Registration Charges alag-alag lines me + total.
- Student form me **Father's Name, Mother's Name, DOB, Gender** — Registration PDF me print hote hain.
- **Receipt aur Certificate PDF ab browser me khulti hain** (preview), pehle seedha download ho jati thi.
- Admin me **search box** (students list filter), **notification bell** me enquiries count, mobile ke liye sidebar toggle.
- Certificate grade ab issue karte waqt diya gaya value dikhata hai (pehle khali tha).
- PDF me Hindi text aane par **garbage characters (jaise à¤…)** nahi aate — ab saaf Latin text print hota hai.

## 5. Server side fixes (pehle se)
- Persistent SQLite session store (restart par logout nahi).
- `/admin` aur `/student` pehle 301 redirect de rahe the — ab 200.
- Graceful shutdown, `/healthz`, DB migration (purana database bhi chalega — columns apne aap add hote hain).

## Purana folder delete karein
1. Purana `dream_computer_institute_full_system` folder **delete** karein.
2. Naya ZIP extract karein.
3. `start.bat` (Windows) ya `./start.sh` (Linux/Mac) chalayein.
4. Browser me **Ctrl + Shift + R** dabakar hard refresh karein — purana CSS cache ho sakta hai.
5. `http://localhost:3000/admin` → naya dark sidebar dashboard dikhega.
