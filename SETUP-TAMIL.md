# MongoDB Atlas + Render setup

## 1. Backup (romba mukkiyam)
Pazhaya app-a stop pannunga (Ctrl+C). Pazhaya project folder-la:
```bat
xcopy data "..\attendance-backup\" /E /I
```

## 2. MongoDB Atlas
1. cloud.mongodb.com-la account, apparam **Free** cluster create pannunga.
2. **Database Access**: oru database user + strong password.
3. **Network Access**: unga PC IP add pannunga (**Add Current IP Address**).
4. **Connect > Drivers**: connection string copy pannunga.

## 3. Intha new project-a PC-la set pannunga
ZIP-a **puthu folder**-la extract pannunga. Pazhaya folder-a thodaadheenga.
CMD-la puthu project folder-ku poi (path-a maathunga):
```bat
cd /d "C:\path\to\new\College-Attendance-Management"
xcopy "C:\path\to\old\College-Attendance-Management\data" data\ /E /I
copy .env.example .env
notepad .env
```
`.env`-la `MONGODB_URI` (unga string, password-oda) and `SESSION_SECRET` podunga.
Password-la `@ # : /` irundha URL-encode pannanum (`@` = `%40`). Letters + numbers password use pannina easy.

Random secret create panna:
```bat
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

## 4. Migrate
```bat
npm install
npm run migrate
```
Ovvoru line-layum `OK`, kadaisila `Migration finished successfully.` varanum.
Marubadi run pannina `Already migrated` nu sollum; duplicate varaadhu.

## 5. Default admin password maathunga
```bat
npm run create-admin
```
Username `admin` kuduthu **puthu password** podunga.

## 6. Test
```bat
npm start
```
http://localhost:3000 open panni check pannunga:
- [ ] Login, logout
- [ ] Dashboard counts, Present/Absent names
- [ ] Students: unhide, search, add, edit, delete, duplicate register number alert
- [ ] Attendance: year unlock, save, date maathi paakkurathu
- [ ] Reports: unlock, year filter, PDF
- [ ] Password change
- [ ] Year Reset: **attendance delete aagum**. Real data-la test pannaadheenga.

## 7. Render deploy
1. GitHub-la **Private** repository create pannunga. `.gitignore` irukkaradhaala `data`, `.env` upload aagaadhu (git use pannina mattum; website-la drag & drop pannina avatra serkkaadheenga).
```bat
git init
git add .
git commit -m "MongoDB version"
git branch -M main
git remote add origin https://github.com/YOUR-NAME/YOUR-REPO.git
git push -u origin main
```
2. Render: **New > Web Service** > repo select > **Free**.
3. Build command `npm install`, Start command `npm start`.
4. **Environment** variables:

| Name | Value |
|---|---|
| MONGODB_URI | Atlas connection string |
| MONGODB_DB | college_attendance |
| SESSION_SECRET | long random text |
| NODE_ENV | production |
| NODE_VERSION | 22 |

`PORT` set panna vendaam; Render-e kudukkum.

5. Atlas **Network Access**-la Render connect aaga `0.0.0.0/0` add pannunga (ella IP-yum allow aagum, so database password strong-aa irukkanum). Render service page-la kaatra outbound IP ranges mattum add pannina innum safe.

Free service konja neram use illana sleep aagum; first open slow-aa irukkum.

## Rollback
Puthu app-a stop panni, pazhaya folder-la `npm start` pannunga; SQLite data appadiye irukkum.
Gavanam: MongoDB-ku maarina apparam podra entries pazhaya SQLite-la irukkaadhu.

## Problem vandha
- `querySrv ECONNREFUSED`: internet DNS problem. DNS-a 8.8.8.8 aakunga, illa vera network try pannunga.
- `Server selection timed out`: Atlas Network Access-la IP add aagala.
- `bad auth`: username / password thappu.
