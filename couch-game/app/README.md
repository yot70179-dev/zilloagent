# מלך הגירבוץ — אפליקציה (iOS + Android)

פרויקט Capacitor שעוטף את המשחק הקיים לאפליקציה אמיתית לחנויות.
אותו קוד של המשחק רץ בתוך אפליקציה native. כל הגרפיקה והנכסים ארוזים מקומית
(`www/`) — המשחק נטען בלי אינטרנט. חיבור האינטרנט נחוץ רק ללוח השיאים/חברים (Firebase).

## מה כבר מוכן כאן
- `www/` — המשחק המלא, עצמאי (three.js + postprocessing + scene.glb, הכול מקומי).
- `capacitor.config.json` — `appId: com.girbutz.kingofscratch`, שם: "מלך הגירבוץ".
- `resources/` — אייקון (1024) + מסך פתיחה (2732), מוכנים ליצירת כל הגדלים.
- `package.json` — התלויות.

## שלבים על המק (פעם אחת)

דרישות: macOS עם **Xcode** (ל‑iOS) ו/או **Android Studio** (לאנדרואיד), ו‑Node 18+.

```bash
cd app
npm install

# מייצר את כל גדלי האייקון והספלאש מתוך resources/
npx @capacitor/assets generate --iconBackgroundColor '#1b1410' --splashBackgroundColor '#1b1410'

# מוסיף את הפלטפורמות
npx cap add ios
npx cap add android

# מסנכרן את www/ והנכסים לפרויקטים ה-native
npx cap sync
```

## בנייה והרצה

**אנדרואיד (הכי קל — תתחיל פה):**
```bash
npx cap open android
```
ב‑Android Studio: Run על אמולטור/מכשיר. ליצירת קובץ להעלאה ל‑Google Play:
Build → Generate Signed Bundle / APK → **Android App Bundle (.aab)**.

**iOS:**
```bash
npx cap open ios
```
ב‑Xcode: בחר את ה‑target → Signing & Capabilities → בחר את ה‑Apple Developer Team שלך
(מזהה ה‑Bundle כבר `com.girbutz.kingofscratch`). Product → Archive → Distribute App → App Store Connect.

## אחרי כל שינוי במשחק
אם נעדכן את המשחק (`../index.html`), מריצים שוב את סקריפט האריזה שמעדכן את `www/`
(הסקריפט נשמר אצל Claude), ואז:
```bash
npx cap sync
```

## הגדרות חנות שצריך למלא (אתה)
- **שם, תיאור, קטגוריה** (Games → Casual/Arcade).
- **דירוג גיל:** מומלץ 17+ / Mature בגלל ההומור. לענות בשאלון התוכן בכנות.
- **צילומי מסך:** אפל בודקת אותם — העדף מסכים "נקיים" (חנות, דמויות, לוח שיאים).
- **מדיניות פרטיות (URL):** חובה בשתי החנויות. יש כתובת אתר: https://yot70179-dev.github.io/
  (צריך להוסיף שם עמוד privacy — אפשר שאכין).
- **Firebase:** עובד כמו שהוא. הקפד שחוקי ה‑Firestore מאפשרים read/write (ראה למטה).

## הערת תוכן (חשוב)
אפל (סעיף 1.1.4) נוקשה עם הומור גס. סיכון דחייה קיים. להקטין:
אין עירום/איברים (יש רק תחתונים — טוב), דירוג 17+, ובחומרי השיווק להציג את המשחק
כהומור/קז'ואל. **גוגל פליי סלחן יותר — שם כדאי לצאת ראשון.**
