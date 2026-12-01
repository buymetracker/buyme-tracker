<p align="center">
  <img src="assets/icon.png?v=2" width="112" alt="BUYME Tracker">
</p>

<h1 align="center">BUYME Tracker</h1>

<p align="center" dir="rtl">
  <b>כל המתנות שלכם ב-BuyMe במקום אחד</b><br>
  יתרה, תוקף, קוד מימוש וסכום כולל. בלחיצה אחת.
</p>

<p align="center">
  <a href="https://buymetracker.github.io/buyme-tracker/#install"><b>📲 דף ההתקנה</b></a>
  &nbsp;·&nbsp;
  <a href="https://buymetracker.github.io/buyme-tracker/">אתר</a>
  &nbsp;·&nbsp;
  <a href="LICENSE">MIT</a>
</p>

---

<div dir="rtl">

## ✨ מה זה עושה

| | |
|---|---|
| 💰 **סכום כולל** | כמה כסף יש לכם בכל המתנות, וכמה פג תוקף ב-90 הימים הקרובים |
| ⏳ **לפי תוקף** | רשימה מסודרת לפי מה שעומד להיגמר ראשון |
| 🔑 **קוד מימוש** | חבוי עד שלוחצים, עם כפתור העתקה |
| 🛒 **סכום הקנייה** | מכניסים סכום ומקבלים אילו שוברים לממש, מהקרוב לפוג |
| 🔎 **מה מחפשים?** | מקלידים מוצר ("מכונת קפה") ומקבלים איפה אפשר לקנות אותו עם המתנות |

## 📲 התקנה

כל ההוראות, עם איורים, ב**[דף ההתקנה](https://buymetracker.github.io/buyme-tracker/#install)**.

| מכשיר | איך |
|---|---|
| **אייפון** (Safari / Chrome) | סימנייה או קיצור דרך |
| **אנדרואיד** (Chrome) | סימנייה, מפעילים מהקלדת השם בשורת הכתובת |
| **מחשב** (Chrome) | תוסף. [להורדה](assets/buyme-tracker-extension.zip) ← `chrome://extensions` ← Load unpacked |

הסימנייה בטלפון קצרה ונטענת מכאן, כך שכל עדכון מגיע אליכם לבד.

## 🔒 פרטיות

- הכל רץ אצלכם בדפדפן, מתוך האתר של BuyMe כשאתם מחוברים.
- הנתונים לא נשלחים לשום שרת. מכאן נטען רק הקוד.
- הקוד פתוח וגלוי לכולם, ב-[`src/tracker.js`](src/tracker.js).

> כלי עצמאי. לא קשור ל-BuyMe ולא מטעמה.

</div>

---

## 🛠 Development

```
src/tracker.js   full source of the phone script
t.js             built script, served by GitHub Pages
extension/       desktop Chrome extension (Manifest V3): opens BuyMe and runs t.js
assets/          icon and packaged extension zip
index.html       landing page
```

Build and publish:

```bash
npm install
npm run build      # src/tracker.js → t.js
git commit -am "Update" && git push   # live for everyone within minutes
```

Phone bookmarklet (loads the latest `t.js` each run):

```js
javascript:(()=>{var s=document.createElement('script');s.charset='utf-8';s.src='https://buymetracker.github.io/buyme-tracker/t.js?'+Date.now();s.onerror=()=>alert('לא הצלחתי לטעון את BUYME Tracker');document.body.appendChild(s)})()
```
