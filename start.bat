@echo off
setlocal
cd /d "%~dp0"
title Dream Computer Institute - Server
echo.
echo ================================================
echo   Dream Computer Institute - Starting Server
echo ================================================
echo.
where node >nul 2>nul
if errorlevel 1 (
  echo ERROR: Node.js install nahi hai.
  echo Node.js 22 LTS install karein: https://nodejs.org/
  echo Install ke baad computer restart karke dobara start.bat chalayein.
  pause
  exit /b 1
)
for /f "tokens=1" %%V in ('node -p "process.versions.node.split('.')[0]"') do set NODE_MAJOR=%%V
if %NODE_MAJOR% LSS 20 (
  echo ERROR: Node.js 20 ya newer chahiye. Current version:
  node -v
  pause
  exit /b 1
)
echo Node version:
node -v
if not exist .env (
  if not exist .env.example (
    echo ERROR: .env.example file nahi mili. ZIP ko poora Extract karein.
    pause
    exit /b 1
  )
  copy .env.example .env >nul
  node -e "const fs=require('fs'),c=require('crypto');let p=fs.readFileSync('.env','utf8');p=p.replace('replace-this-with-a-long-random-secret',c.randomBytes(32).toString('hex'));fs.writeFileSync('.env',p);"
)
node -e "['express','better-sqlite3','pdfkit','bcryptjs'].forEach(p=>require.resolve(p))" >nul 2>nul
if errorlevel 1 (
  echo.
  echo Required packages install / repair ho rahe hain. Internet zaroori hai...
  call npm install --omit=dev
  if errorlevel 1 (
    echo.
    echo ERROR: npm install fail hua. Upar diya error padhein.
    echo Agar better-sqlite3 error aaye to Node.js 22 LTS install karein.
    pause
    exit /b 1
  )
)
echo.
echo Server start ho raha hai. Is window ko band na karein.
echo Website: http://localhost:3000
echo Admin:   http://localhost:3000/admin
echo Student: http://localhost:3000/student
echo.
start "" /b cmd /c "timeout /t 4 /nobreak ^>nul ^& start http://localhost:3000/admin"
call npm start
echo.
echo Server band ho gaya ya start nahi hua. Upar ka error screenshot lekar bhejein.
pause
