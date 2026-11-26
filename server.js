require("dotenv").config();
const express = require("express");
const session = require("express-session");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const bcrypt = require("bcryptjs");
const Razorpay = require("razorpay");
const Database = require("better-sqlite3");
const crypto = require("crypto");
const PDFDocument = require("pdfkit");
const path = require("path");
const fs = require("fs");
const docDesign = require("./pdf/docs.js");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const prod = process.env.NODE_ENV === "production";
if(prod && (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length<32 || /replace-this/.test(process.env.SESSION_SECRET))){
 console.error("FATAL: production में कम से कम 32 अक्षर का SESSION_SECRET सेट करें।");process.exit(1);
}
const dataDir = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(__dirname, "data");
fs.mkdirSync(dataDir, {recursive:true});
const certificateDir=path.join(dataDir,'certificates');fs.mkdirSync(certificateDir,{recursive:true});
const db = new Database(path.join(dataDir,"institute.sqlite"));
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
CREATE TABLE IF NOT EXISTS users(
 id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT UNIQUE NOT NULL,
 password_hash TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('admin','student')),
 student_id INTEGER, created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS students(
 id INTEGER PRIMARY KEY AUTOINCREMENT, student_code TEXT UNIQUE NOT NULL,
 name TEXT NOT NULL, phone TEXT NOT NULL, email TEXT DEFAULT '', address TEXT DEFAULT '',
 course TEXT DEFAULT '', admission_date TEXT NOT NULL, status TEXT DEFAULT 'active',
 login_user_id INTEGER, created_at TEXT DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(login_user_id) REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS courses(
 id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, description TEXT DEFAULT '',
 fee_paise INTEGER NOT NULL DEFAULT 0, duration TEXT DEFAULT '', active INTEGER DEFAULT 1
);
CREATE TABLE IF NOT EXISTS attendance(
 id INTEGER PRIMARY KEY AUTOINCREMENT, student_id INTEGER NOT NULL,
 attendance_date TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('Present','Absent','Leave')),
 note TEXT DEFAULT '', UNIQUE(student_id,attendance_date),
 FOREIGN KEY(student_id) REFERENCES students(id)
);
CREATE TABLE IF NOT EXISTS payments(
 id INTEGER PRIMARY KEY AUTOINCREMENT, student_id INTEGER,
 student_name TEXT NOT NULL, phone TEXT NOT NULL, course_name TEXT NOT NULL,
 amount_paise INTEGER NOT NULL, method TEXT DEFAULT 'Cash', reference TEXT DEFAULT '',
 status TEXT NOT NULL DEFAULT 'paid', razorpay_order_id TEXT UNIQUE,
 razorpay_payment_id TEXT, paid_on TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(student_id) REFERENCES students(id)
);
CREATE TABLE IF NOT EXISTS expenses(
 id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, category TEXT DEFAULT '',
 amount_paise INTEGER NOT NULL, expense_date TEXT NOT NULL, note TEXT DEFAULT '',
 created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS enquiries(
 id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL,phone TEXT NOT NULL,
 course TEXT DEFAULT '',message TEXT DEFAULT '',created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS certificates(
 id INTEGER PRIMARY KEY AUTOINCREMENT, student_id INTEGER NOT NULL,
 certificate_no TEXT UNIQUE NOT NULL, course_name TEXT NOT NULL,
 issue_date TEXT NOT NULL, remarks TEXT DEFAULT '', uploaded_pdf TEXT DEFAULT '',
 FOREIGN KEY(student_id) REFERENCES students(id)
);
`);
try{db.exec("ALTER TABLE certificates ADD COLUMN uploaded_pdf TEXT DEFAULT ''")}catch(e){}
// Lightweight migrations for newer columns (safe to run every start).
function addCol(table,col,decl){try{const cols=db.prepare("PRAGMA table_info("+table+")").all().map(c=>c.name);if(!cols.includes(col))db.exec("ALTER TABLE "+table+" ADD COLUMN "+col+" "+decl)}catch(e){}}
addCol("payments","breakdown","TEXT DEFAULT ''");
addCol("students","father_name","TEXT DEFAULT ''");
addCol("students","mother_name","TEXT DEFAULT ''");
addCol("students","dob","TEXT DEFAULT ''");
addCol("students","gender","TEXT DEFAULT ''");
addCol("courses","pdf_file","TEXT DEFAULT ''");
addCol("enquiries","status","TEXT DEFAULT 'new'");
db.exec(`CREATE TABLE IF NOT EXISTS notifications(id INTEGER PRIMARY KEY AUTOINCREMENT,title TEXT NOT NULL,message TEXT NOT NULL,created_at TEXT DEFAULT CURRENT_TIMESTAMP);`);
const q = (sql,...p)=>db.prepare(sql).get(...p);
const all = (sql,...p)=>db.prepare(sql).all(...p);
const run = (sql,...p)=>db.prepare(sql).run(...p);

// Persistent session store (SQLite) — keeps admin/student logins alive after a server restart.
db.exec(`CREATE TABLE IF NOT EXISTS sessions(
 sid TEXT PRIMARY KEY, sess TEXT NOT NULL, expires INTEGER NOT NULL
);`);
class SqliteSessionStore extends session.Store{
 get(sid,cb){try{const r=q("SELECT sess,expires FROM sessions WHERE sid=?",sid);if(!r||r.expires<Date.now())return cb(null,null);cb(null,JSON.parse(r.sess))}catch(e){cb(e)}}
 set(sid,sess,cb){try{const exp=sess?.cookie?.expires?new Date(sess.cookie.expires).getTime():Date.now()+4*60*60*1000;run("INSERT INTO sessions(sid,sess,expires) VALUES(?,?,?) ON CONFLICT(sid) DO UPDATE SET sess=excluded.sess,expires=excluded.expires",sid,JSON.stringify(sess),exp);cb&&cb(null)}catch(e){cb&&cb(e)}}
 destroy(sid,cb){try{run("DELETE FROM sessions WHERE sid=?",sid);cb&&cb(null)}catch(e){cb&&cb(e)}}
 touch(sid,sess,cb){this.set(sid,sess,cb)}
 length(cb){try{cb(null,q("SELECT COUNT(*) n FROM sessions").n)}catch(e){cb(e)}}
 clear(cb){try{run("DELETE FROM sessions");cb&&cb(null)}catch(e){cb&&cb(e)}}
}
setInterval(()=>{try{run("DELETE FROM sessions WHERE expires<?",Date.now())}catch(e){}},60*60*1000).unref();
const defaults = {
 institute_name:"Dream Computer Institute", tagline:"Learn • Grow • Succeed",
 address:"अपना संस्थान का पता Admin Panel में जोड़ें", phone:"अपना मोबाइल नंबर जोड़ें",
 email:"अपना ईमेल जोड़ें", whatsapp:"", about:"कंप्यूटर और डिजिटल स्किल्स सीखने के लिए आपका साथी।",
 currency:"INR"
};
const getSetting = db.prepare("SELECT value FROM settings WHERE key=?");
const setSetting = db.prepare("INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value");
for(const [k,v] of Object.entries(defaults)) if(!getSetting.get(k)) setSetting.run(k,v);
if(q("SELECT COUNT(*) n FROM courses").n===0){
 const ins=db.prepare("INSERT INTO courses(name,description,fee_paise,duration) VALUES(?,?,?,?)");
 ins.run("Basic Computer","कंप्यूटर की शुरुआती जानकारी",0,"अपडेट करें");
 ins.run("MS Office","Word, Excel और Presentation",0,"अपडेट करें");
 ins.run("Tally","Accounting software का परिचय",0,"अपडेट करें");
}
app.use(helmet({contentSecurityPolicy:false}));
app.use(express.json({limit:"250kb"}));
app.use(express.urlencoded({extended:false,limit:"50kb"}));
if(prod) app.set("trust proxy",1);
app.get("/healthz",(req,res)=>{try{q("SELECT 1");res.json({ok:true})}catch(e){res.status(500).json({ok:false})}});
app.use(session({
 name:"dci_session",secret:process.env.SESSION_SECRET||"dev-only-change-this-secret",
 store:new SqliteSessionStore(),
 resave:false,saveUninitialized:false,
 cookie:{httpOnly:true,sameSite:"strict",secure:prod,maxAge:4*60*60*1000}
}));
app.use(express.static(path.join(__dirname,"public"),{maxAge:prod?"1h":0,redirect:false}));
const limiter=rateLimit({windowMs:15*60*1000,limit:30,standardHeaders:true,legacyHeaders:false,skipSuccessfulRequests:true});
const clean=(v,n=500)=>String(v??"").trim().slice(0,n);
const phoneOk=v=>/^[0-9]{10}$/.test(String(v||""));
const admin=(req,res,next)=>req.session?.role==="admin"?next():res.status(401).json({error:"Admin login आवश्यक है।"});
const student=(req,res,next)=>req.session?.role==="student"?next():res.status(401).json({error:"Student login आवश्यक है।"});
const adminOrStudent=(req,res,next)=>["admin","student"].includes(req.session?.role)?next():res.status(401).send("Login आवश्यक है।");
const staff=(req,res,next)=>req.session?.role==="admin"?next():res.status(403).json({error:"Permission denied"});
function rp(){return process.env.RAZORPAY_KEY_ID&&process.env.RAZORPAY_KEY_SECRET?new Razorpay({key_id:process.env.RAZORPAY_KEY_ID,key_secret:process.env.RAZORPAY_KEY_SECRET}):null;}
function money(v){return `₹${(Number(v||0)/100).toFixed(2)}`;}
function sendPdf(res,filename,build){
 res.setHeader("Content-Type","application/pdf");res.setHeader("Content-Disposition",`inline; filename="${filename}"`);
 const doc=new PDFDocument({margin:0,size:"A4",bufferPages:false});doc.pipe(res);
 doc.font("Helvetica");
 build(doc);doc.end();
}
function pdfCtx(){
 const addr=getSetting.get("address")?.value||"";
 // Skip the default Hindi placeholder so no junk text is printed in the Latin-only PDF header.
 const usable=addr&&!/[\u0900-\u097F]/.test(addr)&&!/Admin Panel/i.test(addr);
 return {institute:getSetting.get("institute_name")?.value||defaults.institute_name,
         address:usable?addr:""};
}
function pdfHeader(doc,title){
 const institute=getSetting.get("institute_name")?.value||defaults.institute_name;
 doc.fontSize(20).fillColor("#173b72").text(institute,{align:"center"});
 doc.moveDown(.3);doc.fontSize(10).fillColor("#52627a").text(getSetting.get("address")?.value||"",{align:"center"});
 doc.moveDown();doc.moveTo(52,doc.y).lineTo(543,doc.y).strokeColor("#2563eb").stroke();doc.moveDown();
 doc.fontSize(17).fillColor("#15233b").text(title,{align:"center"});doc.moveDown();
}
function nextCode(prefix,table,col){
 const n=q(`SELECT COALESCE(MAX(id),0)+1 n FROM ${table}`).n;
 return prefix+String(n).padStart(5,"0");
}

// First-run setup: create the first admin account exactly once.
app.get("/api/setup/status",(req,res)=>res.json({needed:q("SELECT COUNT(*) n FROM users WHERE role='admin'").n===0}));
app.post("/api/setup/admin",limiter,async(req,res)=>{
 if(q("SELECT COUNT(*) n FROM users WHERE role='admin'").n>0)return res.status(403).json({error:"Admin पहले से बना हुआ है।"});
 const username=clean(req.body.username,60),password=String(req.body.password||"");
 if(!/^[a-zA-Z0-9_.-]{4,60}$/.test(username)||password.length<12)return res.status(400).json({error:"Username कम से कम 4 अक्षर और password कम से कम 12 अक्षर का रखें।"});
 const hash=await bcrypt.hash(password,12);
 const info=run("INSERT INTO users(username,password_hash,role) VALUES(?,?,'admin')",username,hash);
 req.session.regenerate(err=>{if(err)return res.status(500).json({error:"Session error"});req.session.role="admin";req.session.userId=info.lastInsertRowid;res.json({ok:true});});
});
app.post("/api/auth/login",limiter,async(req,res)=>{
 const username=clean(req.body.username,80),password=String(req.body.password||"");
 const u=q("SELECT * FROM users WHERE username=? LIMIT 1",username);
 if(!u||!(await bcrypt.compare(password,u.password_hash)))return res.status(401).json({error:"Login details गलत हैं।"});
 if(u.role==="student"&&q("SELECT status FROM students WHERE login_user_id=?",u.id)?.status==="inactive")return res.status(403).json({error:"यह student account बंद है। Institute से संपर्क करें।"});
 req.session.regenerate(err=>{if(err)return res.status(500).json({error:"Session error"});req.session.role=u.role;req.session.userId=u.id;res.json({ok:true,role:u.role});});
});
app.post("/api/auth/logout",(req,res)=>req.session.destroy(()=>res.json({ok:true})));
app.get("/api/auth/me",(req,res)=>res.json({role:req.session?.role||null}));

app.get("/api/public/site",(req,res)=>{
 const settings=Object.fromEntries(all("SELECT key,value FROM settings").map(x=>[x.key,x.value]));
 const courses=all("SELECT id,name,description,fee_paise,duration FROM courses WHERE active=1 ORDER BY id");
 res.json({settings,courses,paymentConfigured:!!rp(),keyId:process.env.RAZORPAY_KEY_ID||""});
});
app.post("/api/enquiries",(req,res)=>{
 const name=clean(req.body.name,100),phone=clean(req.body.phone,10),course=clean(req.body.course,100);
 if(!name||!phoneOk(phone)||!course)return res.status(400).json({error:"नाम, सही मोबाइल नंबर और कोर्स आवश्यक हैं।"});
 run("INSERT INTO enquiries(name,phone,course,message,status) VALUES(?,?,?,?,'new')",name,phone,course,clean(req.body.message,1000));
 res.json({ok:true,message:"Enquiry प्राप्त हुई। Hamari team जल्द संपर्क करेगी।"});
});
// Admin enquiry follow-up (mark contacted / delete spam).
app.get("/api/admin/enquiries",admin,(req,res)=>res.json(all("SELECT * FROM enquiries ORDER BY id DESC LIMIT 500")));
app.put("/api/admin/enquiries/:id",admin,(req,res)=>{
 const st=req.body.status==="done"?"done":"new";
 run("UPDATE enquiries SET status=? WHERE id=?",st,Number(req.params.id));
 res.json({ok:true});
});
app.delete("/api/admin/enquiries/:id",admin,(req,res)=>{
 run("DELETE FROM enquiries WHERE id=?",Number(req.params.id));
 res.json({ok:true});
});

// Admin overview and institute settings
app.get("/api/admin/dashboard",admin,(req,res)=>{
 const students=all("SELECT id,student_code,name,phone,course,status,admission_date FROM students ORDER BY id DESC LIMIT 500");
 const courses=all("SELECT * FROM courses ORDER BY id DESC");
 const enquiries=all("SELECT * FROM enquiries ORDER BY id DESC LIMIT 200");
 res.json({students,courses,enquiries,settings:Object.fromEntries(all("SELECT key,value FROM settings").map(x=>[x.key,x.value]))});
});
app.put("/api/admin/settings",admin,(req,res)=>{
 const keys=["institute_name","tagline","address","phone","email","whatsapp","about"];
 const tx=db.transaction(()=>keys.forEach(k=>{if(req.body[k]!==undefined)setSetting.run(k,clean(req.body[k],1500));}));
 tx();res.json({ok:true});
});
app.post("/api/admin/courses/:id/upload-pdf",admin,express.raw({type:"application/pdf",limit:"12mb"}),(req,res)=>{
 const c=q("SELECT id FROM courses WHERE id=?",Number(req.params.id));
 if(!c)return res.status(404).json({error:"Course not found"});
 if(!Buffer.isBuffer(req.body)||req.body.length<8||req.body.subarray(0,5).toString()!=="%PDF-")return res.status(400).json({error:"Valid PDF file required (maximum 12 MB)"});
 const dir=path.join(dataDir,"course-pdfs");fs.mkdirSync(dir,{recursive:true});
 const filename=`course-${c.id}.pdf`;fs.writeFileSync(path.join(dir,filename),req.body);
 run("UPDATE courses SET pdf_file=? WHERE id=?",filename,c.id);res.json({ok:true});
});
app.get("/api/courses/:id/details.pdf",adminOrStudent,(req,res)=>{
 const c=q("SELECT id,name,pdf_file FROM courses WHERE id=?",Number(req.params.id));
 if(!c||!c.pdf_file)return res.status(404).send("Course PDF not found");
 if(req.session.role==="student"){const st=q("SELECT course FROM students WHERE login_user_id=?",req.session.userId);if(!st||st.course!==c.name)return res.status(403).send("Not allowed");}
 const f=path.join(dataDir,"course-pdfs",path.basename(c.pdf_file));if(!fs.existsSync(f))return res.status(404).send("Course PDF not found");res.setHeader("Content-Type","application/pdf");res.setHeader("Content-Disposition",`inline; filename="${c.name.replace(/[^a-z0-9_-]/gi,'_')}-details.pdf"`);fs.createReadStream(f).pipe(res);
});
app.post("/api/admin/courses",admin,(req,res)=>{
 const name=clean(req.body.name,100),fee=Number(req.body.fee);
 if(!name||!Number.isFinite(fee)||fee<0||fee>1000000)return res.status(400).json({error:"Course name और valid fee भरें।"});
 const x=run("INSERT INTO courses(name,description,fee_paise,duration,active) VALUES(?,?,?,?,1)",name,clean(req.body.description,500),Math.round(fee*100),clean(req.body.duration,100));
 res.json({ok:true,id:x.lastInsertRowid});
});
app.put("/api/admin/courses/:id",admin,(req,res)=>{
 const fee=Number(req.body.fee),name=clean(req.body.name,100);
 if(!name||!Number.isFinite(fee)||fee<0)return res.status(400).json({error:"Course data गलत है।"});
 run("UPDATE courses SET name=?,description=?,fee_paise=?,duration=?,active=? WHERE id=?",name,clean(req.body.description,500),Math.round(fee*100),clean(req.body.duration,100),req.body.active?1:0,Number(req.params.id));
 res.json({ok:true});
});
app.delete("/api/admin/courses/:id",admin,(req,res)=>{run("UPDATE courses SET active=0 WHERE id=?",Number(req.params.id));res.json({ok:true});});

// Student admission + auto generated student code and login credentials.
app.post("/api/admin/students",admin,async(req,res)=>{
 const name=clean(req.body.name,100),phone=clean(req.body.phone,10),email=clean(req.body.email,120),course=clean(req.body.course,100);
 const password=String(req.body.password||"");
 if(!name||!phoneOk(phone)||!course||password.length<8)return res.status(400).json({error:"Name, 10 digit phone, course और कम से कम 8 अक्षर का student password आवश्यक है।"});
 const code=nextCode("DCI", "students","student_code");
 const username=code;
 const hash=await bcrypt.hash(password,12);
 const tx=db.transaction(()=>{
   const u=run("INSERT INTO users(username,password_hash,role) VALUES(?,?,'student')",username,hash);
   const s=run("INSERT INTO students(student_code,name,phone,email,address,course,admission_date,login_user_id,father_name,mother_name,dob,gender) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",code,name,phone,email,clean(req.body.address,500),course,clean(req.body.admission_date,10)||new Date().toISOString().slice(0,10),u.lastInsertRowid,clean(req.body.father_name,100),clean(req.body.mother_name,100),clean(req.body.dob,10),clean(req.body.gender,10));
   run("UPDATE users SET student_id=? WHERE id=?",s.lastInsertRowid,u.lastInsertRowid);
   return s.lastInsertRowid;
 });
 const id=tx();res.json({ok:true,id,studentId:code,username,password});
});
app.get("/api/admin/students",admin,(req,res)=>res.json(all("SELECT id,student_code,name,phone,email,address,course,admission_date,status FROM students ORDER BY id DESC")));
app.put("/api/admin/students/:id",admin,(req,res)=>{
 run("UPDATE students SET name=?,phone=?,email=?,address=?,course=?,status=? WHERE id=?",clean(req.body.name,100),clean(req.body.phone,10),clean(req.body.email,120),clean(req.body.address,500),clean(req.body.course,100),req.body.status==="inactive"?"inactive":"active",Number(req.params.id));
 res.json({ok:true});
});
app.get("/api/student/course-details.pdf",student,(req,res)=>{
 const st=q("SELECT course FROM students WHERE login_user_id=?",req.session.userId);const c=st&&q("SELECT id,name,pdf_file FROM courses WHERE name=? AND active=1 ORDER BY id DESC LIMIT 1",st.course);if(!c||!c.pdf_file)return res.status(404).send("Course PDF not found");const f=path.join(dataDir,"course-pdfs",path.basename(c.pdf_file));if(!fs.existsSync(f))return res.status(404).send("Course PDF not found");res.setHeader("Content-Type","application/pdf");res.setHeader("Content-Disposition","inline; filename=Course-Details.pdf");fs.createReadStream(f).pipe(res);
});
app.get("/api/student/notifications",student,(req,res)=>res.json(all("SELECT id,title,message,created_at FROM notifications ORDER BY id DESC LIMIT 100")));
app.get("/api/student/shared-certificate",student,(req,res)=>{
 const filename=getSetting.get("shared_certificate_pdf")?.value||"";if(!filename)return res.status(404).send("Certificate PDF not uploaded");
 const f=path.join(certificateDir,path.basename(filename));if(!fs.existsSync(f))return res.status(404).send("Certificate PDF not found");res.setHeader("Content-Type","application/pdf");res.setHeader("Content-Disposition","inline; filename=Institute-Certificate.pdf");fs.createReadStream(f).pipe(res);
});
app.get("/api/student/profile",student,(req,res)=>{
 const s=q("SELECT id,student_code,name,phone,email,address,course,admission_date,status FROM students WHERE login_user_id=?",req.session.userId);
 if(!s)return res.status(404).json({error:"Student record नहीं मिला।"});
 const payments=all("SELECT id,course_name,amount_paise,method,status,paid_on FROM payments WHERE student_id=? ORDER BY id DESC",s.id);
 const attendance=all("SELECT attendance_date,status,note FROM attendance WHERE student_id=? ORDER BY attendance_date DESC LIMIT 100",s.id);
 const certificates=all("SELECT id,certificate_no,course_name,issue_date FROM certificates WHERE student_id=? ORDER BY id DESC",s.id);
 res.json({student:s,payments,attendance,certificates,sharedCertificate:!!(getSetting.get("shared_certificate_pdf")?.value),coursePdf:!!q("SELECT pdf_file FROM courses WHERE name=? AND pdf_file<>''",s.course)});
});

const ownStudentId=req=>q("SELECT id FROM students WHERE login_user_id=?",req.session.userId)?.id;

// Student registration form PDF: available to the logged-in student and Admin.
app.get("/api/students/:id/registration.pdf",adminOrStudent,(req,res)=>{
 const s=q("SELECT * FROM students WHERE id=?",Number(req.params.id));
 if(!s||(req.session.role==="student"&&s.id!==ownStudentId(req)))return res.status(404).send("Student not found");
 const dur=q("SELECT duration FROM courses WHERE name=? ORDER BY active DESC,id DESC LIMIT 1",s.course)?.duration||"";
 sendPdf(res,`registration-${s.student_code}.pdf`,doc=>docDesign.registration(doc,{...s,duration:dur},pdfCtx()));
});

// Fee collection, manual or Razorpay.
app.post("/api/admin/payments/manual",admin,(req,res)=>{
 const studentId=Number(req.body.student_id),amount=Number(req.body.amount);
 const s=q("SELECT * FROM students WHERE id=?",studentId);
 if(!s||!Number.isFinite(amount)||amount<=0||amount>1000000)return res.status(400).json({error:"Student या amount गलत है।"});
 const reg=Math.max(0,Math.min(Number(req.body.registration_charge||0)||0,amount));
 const items=reg>0?[{label:`Course Fees (${s.course})`,amount:Math.round((amount-reg)*100)},{label:"Registration Charges",amount:Math.round(reg*100)}]:[{label:`Course Fees (${s.course})`,amount:Math.round(amount*100)}];
 const x=run("INSERT INTO payments(student_id,student_name,phone,course_name,amount_paise,method,reference,status,paid_on,breakdown) VALUES(?,?,?,?,?,?,?,?,?,?)",s.id,s.name,s.phone,s.course,Math.round(amount*100),clean(req.body.method,40)||"Cash",clean(req.body.reference,100),"paid",clean(req.body.paid_on,10)||new Date().toISOString().slice(0,10),JSON.stringify(items));
 res.json({ok:true,paymentId:x.lastInsertRowid});
});
app.get("/api/admin/payments",admin,(req,res)=>res.json(all("SELECT * FROM payments ORDER BY id DESC LIMIT 1000")));
app.get("/api/receipts/:id.pdf",adminOrStudent,(req,res)=>{
 const p=q("SELECT * FROM payments WHERE id=?",Number(req.params.id));
 if(!p||(req.session.role==="student"&&p.student_id!==ownStudentId(req)))return res.status(404).send("Receipt not found");
 let items=[];try{items=JSON.parse(p.breakdown||"[]")}catch(e){items=[]}
 sendPdf(res,`fee-receipt-${p.id}.pdf`,doc=>docDesign.receipt(doc,{
   ...p,
   receipt_no:`FEE${new Date(p.paid_on||Date.now()).getFullYear()}${String(p.id).padStart(3,"0")}`,
   student_code:q("SELECT student_code FROM students WHERE id=?",p.student_id)?.student_code||"-",
   items
 },pdfCtx()));
});

// Attendance by date. One attendance record per student per day.
app.get("/api/admin/attendance",admin,(req,res)=>{
 const date=clean(req.query.date,10)||new Date().toISOString().slice(0,10);
 res.json({date,students:all("SELECT s.id,s.student_code,s.name,s.course,a.status,a.note FROM students s LEFT JOIN attendance a ON a.student_id=s.id AND a.attendance_date=? WHERE s.status='active' ORDER BY s.name",date)});
});
app.post("/api/admin/attendance",admin,(req,res)=>{
 const date=clean(req.body.date,10),items=Array.isArray(req.body.items)?req.body.items:[];
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||items.length>1000)return res.status(400).json({error:"Date या attendance list गलत है।"});
 const save=db.prepare("INSERT INTO attendance(student_id,attendance_date,status,note) VALUES(?,?,?,?) ON CONFLICT(student_id,attendance_date) DO UPDATE SET status=excluded.status,note=excluded.note");
 const tx=db.transaction(()=>items.forEach(x=>{if(["Present","Absent","Leave"].includes(x.status))save.run(Number(x.student_id),date,x.status,clean(x.note,250));}));
 tx();res.json({ok:true});
});
app.get("/api/admin/attendance/report",admin,(req,res)=>{
 const from=clean(req.query.from,10),to=clean(req.query.to,10);
 res.json(all(`SELECT s.student_code,s.name,s.course,
 SUM(CASE WHEN a.status='Present' THEN 1 ELSE 0 END) present,
 SUM(CASE WHEN a.status='Absent' THEN 1 ELSE 0 END) absent,
 SUM(CASE WHEN a.status='Leave' THEN 1 ELSE 0 END) leaves
 FROM students s LEFT JOIN attendance a ON a.student_id=s.id AND a.attendance_date BETWEEN ? AND ?
 GROUP BY s.id ORDER BY s.name`,from,to));
});

// Certificate issue and PDF.
app.post("/api/admin/certificates",admin,(req,res)=>{
 const studentId=Number(req.body.student_id),course=clean(req.body.course_name,120),date=clean(req.body.issue_date,10)||new Date().toISOString().slice(0,10);
 const s=q("SELECT * FROM students WHERE id=?",studentId);
 if(!s||!course)return res.status(400).json({error:"Student और course आवश्यक हैं।"});
 const no=nextCode("DCI-CERT-","certificates","certificate_no");
 const x=run("INSERT INTO certificates(student_id,certificate_no,course_name,issue_date,remarks) VALUES(?,?,?,?,?)",studentId,no,course,date,clean(req.body.remarks,500));
 res.json({ok:true,id:x.lastInsertRowid,certificateNo:no});
});
app.get("/api/admin/certificates",admin,(req,res)=>res.json(all("SELECT c.*,s.name,s.student_code FROM certificates c JOIN students s ON s.id=c.student_id ORDER BY c.id DESC")));
// One common institute certificate PDF is visible to every logged-in student.
app.post("/api/admin/shared-certificate/upload",admin,express.raw({type:"application/pdf",limit:"12mb"}),(req,res)=>{
 if(!Buffer.isBuffer(req.body)||req.body.length<8||req.body.subarray(0,5).toString()!=="%PDF-")return res.status(400).json({error:"Valid PDF file required (maximum 12 MB)"});
 const filename="shared-institute-certificate.pdf";fs.writeFileSync(path.join(certificateDir,filename),req.body);setSetting.run("shared_certificate_pdf",filename);res.json({ok:true});
});
app.post("/api/admin/notifications",admin,(req,res)=>{
 const title=clean(req.body.title,120),message=clean(req.body.message,2000);if(!title||!message)return res.status(400).json({error:"Title and message required"});
 const x=run("INSERT INTO notifications(title,message) VALUES(?,?)",title,message);const recipients=q("SELECT COUNT(*) n FROM students").n;res.json({ok:true,id:x.lastInsertRowid,recipients});
});
app.get("/api/admin/notifications",admin,(req,res)=>res.json(all("SELECT * FROM notifications ORDER BY id DESC LIMIT 100")));
// Admin can attach an institute-issued PDF to a certificate; the owner student can download it.
app.post("/api/admin/certificates/:id/upload-pdf",admin,express.raw({type:"application/pdf",limit:"12mb"}),(req,res)=>{
 const c=q("SELECT id,certificate_no FROM certificates WHERE id=?",Number(req.params.id));
 if(!c)return res.status(404).json({error:"Certificate not found"});
 if(!Buffer.isBuffer(req.body)||req.body.length<8||req.body.subarray(0,5).toString()!=="%PDF-")return res.status(400).json({error:"Valid PDF file required (maximum 12 MB)"});
 const filename=`${c.certificate_no.replace(/[^a-zA-Z0-9_-]/g,'')}.pdf`;
 fs.writeFileSync(path.join(certificateDir,filename),req.body);
 run("UPDATE certificates SET uploaded_pdf=? WHERE id=?",filename,c.id);
 res.json({ok:true});
});
app.get("/api/certificates/:id/download",adminOrStudent,(req,res)=>{
 const c=q("SELECT * FROM certificates WHERE id=?",Number(req.params.id));
 if(!c||(req.session.role==="student"&&c.student_id!==ownStudentId(req)))return res.status(404).send("Certificate not found");
 if(c.uploaded_pdf&&fs.existsSync(path.join(certificateDir,c.uploaded_pdf)))return res.download(path.join(certificateDir,c.uploaded_pdf),`certificate-${c.certificate_no}.pdf`);
 return res.redirect(`/api/certificates/${c.id}.pdf`);
});
app.get("/api/certificates/:id.pdf",adminOrStudent,(req,res)=>{
 const c=q("SELECT c.*,s.name,s.student_code FROM certificates c JOIN students s ON s.id=c.student_id WHERE c.id=?",Number(req.params.id));
 if(!c||(req.session.role==="student"&&c.student_id!==ownStudentId(req)))return res.status(404).send("Certificate not found");
 sendPdf(res,`certificate-${c.certificate_no}.pdf`,doc=>docDesign.certificate(doc,{
   ...c, grade:c.remarks||"A+"
 },pdfCtx()));
});

// Income/expense monthly books and profit-loss.
app.post("/api/admin/expenses",admin,(req,res)=>{
 const categories=["बिजली बिल","इंटरनेट बिल","कंप्यूटर रिपेयरिंग","कर्मचारी की सैलरी","दुकान / संस्थान का किराया","स्टेशनरी","मार्केटिंग","अन्य खर्च"];
 const title=clean(req.body.title,120),category=clean(req.body.category,80),amount=Number(req.body.amount),date=clean(req.body.expense_date,10);
 if(!title||!Number.isFinite(amount)||amount<=0||amount>10000000||!/^\d{4}-\d{2}-\d{2}$/.test(date))return res.status(400).json({error:"Expense title, valid amount और date भरें।"});
 const x=run("INSERT INTO expenses(title,category,amount_paise,expense_date,note) VALUES(?,?,?,?,?)",title,category,Math.round(amount*100),date,clean(req.body.note,500));
 res.json({ok:true,id:x.lastInsertRowid});
});
app.get("/api/admin/expenses",admin,(req,res)=>res.json(all("SELECT * FROM expenses ORDER BY expense_date DESC,id DESC LIMIT 1000")));
app.delete("/api/admin/expenses/:id",admin,(req,res)=>{run("DELETE FROM expenses WHERE id=?",Number(req.params.id));res.json({ok:true})});
app.get("/api/admin/profit-loss",admin,(req,res)=>{
 const month=clean(req.query.month,7)||new Date().toISOString().slice(0,7);
 if(!/^\d{4}-\d{2}$/.test(month))return res.status(400).json({error:"Month YYYY-MM format में दें।"});
 const income=q("SELECT COALESCE(SUM(amount_paise),0) total FROM payments WHERE status='paid' AND substr(paid_on,1,7)=?",month).total;
 const expense=q("SELECT COALESCE(SUM(amount_paise),0) total FROM expenses WHERE substr(expense_date,1,7)=?",month).total;
 const daily=all(`SELECT day, SUM(income) income, SUM(expense) expense FROM (
 SELECT paid_on day,amount_paise income,0 expense FROM payments WHERE status='paid' AND substr(paid_on,1,7)=?
 UNION ALL SELECT expense_date day,0 income,amount_paise expense FROM expenses WHERE substr(expense_date,1,7)=?
 ) GROUP BY day ORDER BY day`,month,month);
 res.json({month,income_paise:income,expense_paise:expense,profit_paise:income-expense,daily});
});

// Student-facing self service.
app.get(["/student","/student/"],(req,res)=>res.sendFile(path.join(__dirname,"public/student/index.html")));
app.get(["/admin","/admin/"],(req,res)=>res.sendFile(path.join(__dirname,"public/admin/index.html")));
app.use("/api",(req,res)=>res.status(404).json({error:"Not found"}));
app.get("*",(req,res)=>res.sendFile(path.join(__dirname,"public/index.html")));
const server=app.listen(PORT,()=>console.log(`Dream Computer Institute running on http://localhost:${PORT}`));
for(const sig of ["SIGTERM","SIGINT"]) process.on(sig,()=>{console.log(`${sig} received, shutting down...`);server.close(()=>{try{db.close()}catch(e){}process.exit(0)});setTimeout(()=>process.exit(0),8000).unref()});
