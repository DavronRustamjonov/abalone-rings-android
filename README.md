# Abalone Rings

Android ilovasi Abalone qobig‘idagi halqalar sonini biologik o‘lchovlar asosida prognoz qiladi. Model va tajriba fayllari APK ichida joylashgan. Hisoblash va CSV eksporti qurilmada bajariladi.

**[Android APK relizi](../../releases/latest)** · Android 7.0+ va yangilangan Android System WebView yoki Chrome.

## Ilovadan foydalanish

1. **Prognoz** bo‘limida sinov namunasini tanlang yoki Sex va yettita o‘lchovni kiriting. UCI faylida sonli belgilar 200 ga bo‘lingan. Asl mm yoki gramm qiymatlari bilan ishlaganda avval shu masshtabga o‘ting.
2. **Rings prognozini olish** tugmasini bosing. Chiqish kasrli halqa sonida beriladi. Namuna tanlanganda haqiqiy Rings va mutlaq xato ham ko‘rsatiladi.
3. **Tajriba** bo‘limida modellar jadvali, haqiqiy va prognoz qiymatlarning nuqtali grafigi, Rings va uzunlik guruhlari xatosi hamda belgilar ahamiyati mavjud. CSV tugmalari Android saqlash oynasini ochadi.
4. **Himoya** bo‘limi model tanlovi, qolgan xatolar va qo‘llash shartlarini tajriba raqamlari bilan tushuntiradi.

## Tajriba metodikasi

UCI ID 1 dagi asl [abalone.data](data/abalone.data) faylidan 4 177 noyob kirish qatori va 9 ustun olindi. Sex uchun F, I va M toifalari one-hot kodlandi. Sonli ustunlar bo‘yicha standartlash statistikasi har bir o‘qitish foldida alohida hisoblandi.

Avval 12 namuna namoyish uchun ajratildi. Qolgan qatorlar 3 332 trening va 833 yakuniy testga bo‘lindi. Bo‘linish va trening ichidagi besh fold 1–7, 8–10, 11–14 va 15+ Rings guruhlari bo‘yicha stratifikatsiya qilindi. Tasodifiy urug‘ 42. Topilgan parametrlar bilan model butun treningda qayta o‘qitildi. Yakuniy test yoki 12 namoyish qatori parametrlarni tanlashga kiritilmadi.

| Model | 5-fold CV MAE | Test MAE | Test RMSE | Test R² |
| --- | ---: | ---: | ---: | ---: |
| Median tayanch | 2,3601 | 2,3806 | 3,3946 | −0,0986 |
| Ridge | 1,5673 | 1,6381 | 2,2473 | 0,5185 |
| SVR (RBF) | 1,4428 | 1,4935 | 2,1566 | 0,5566 |
| Random Forest | 1,4859 | 1,5363 | 2,1752 | 0,5489 |
| **SVR + hosila belgilar** | **1,4317** | 1,4937 | **2,1381** | **0,5642** |

MAE o‘rtacha mutlaq xatoni, RMSE esa katta xatolarga ko‘proq og‘irlik beradigan kvadratik xatoni halqalarda ifodalaydi. R² birliksiz. Model tanlovi uchun oldindan belgilangan mezon CV MAE bo‘ldi. Kengaytirilgan SVRda C = 8, gamma = 0,05, epsilon = 0,45. U uzunlik × diametr × balandlik hajm proksisini, umumiy vaznning log1p qiymatini, shuningdek go‘sht, ichki a’zolar va qobiq vaznining umumiy vaznga nisbatlarini ishlatadi. Oddiy SVR test MAE bo‘yicha 0,0002 halqaga oldinda, kengaytirilgan SVR esa test RMSE va R² bo‘yicha oldinda.

| Haqiqiy Rings | n | MAE | RMSE | Prognoz − haqiqiy |
| --- | ---: | ---: | ---: | ---: |
| 1–7 | 167 | 0,937 | 1,237 | +0,762 |
| 8–10 | 377 | 1,030 | 1,312 | +0,396 |
| 11–14 | 216 | 1,696 | 2,129 | −1,128 |
| 15+ | 73 | 4,564 | 5,135 | −4,532 |

Length guruhlaridagi MAE kichikdan kattaga 1,237, 1,524 va 1,711. Chegaralar trening kvantillaridan olindi. Har bir guruhdagi R² shu guruhning o‘z o‘rtachasi va dispersiyasi asosida hisoblanadi.

Vazn belgilari olib tashlanganda MAE 1,757 ga ko‘tarildi. Geometriya chiqarilganda MAE 1,493 atrofida qoldi. Bunga geometriya va vazn belgilarining o‘zaro bog‘liqligi ta’sir qilishi mumkin. Guruhli permutatsiya testida geometriya va vazn tegishli hosila belgilar bilan birga qayta hisoblanadi. Permutatsiya o‘lchovlar orasidagi bog‘lanishni buzishi mumkin, shuning uchun natija modelning belgilarga tayanishini ko‘rsatadi va sababiy ta’sirni o‘lchamaydi.

Ilova bir xil masshtab va o‘lchash usulidagi, UCI namunalariga o‘xshash abalonelar uchun dastlabki baho beradi. Noyob 15+ Rings holatlarida va boshqa populyatsiyalarda natijani haqiqiy hisoblash bilan tekshirish muhim. UCI izohi bo‘yicha yosh (yil) = Rings + 1,5. Model, metrikalar va APK chiqishining maqsad ustuni **Rings**.

## Fayllar va qayta ishga tushirish

| Fayl | Mazmuni |
| --- | --- |
| [pipeline.joblib](results/pipeline.joblib) | Hosila belgilar, one-hot, standartlash va SVR qadamlarini o‘z ichiga olgan o‘qitilgan scikit-learn pipeline |
| [model.json](app/src/main/assets/model.json) | Android prognozi uchun portativ parametrlar |
| [models.csv](results/models.csv) | CV va test ko‘rsatkichlari, model parametrlari |
| [errors_by_group.csv](results/errors_by_group.csv) | Rings va Length guruhlari bo‘yicha n, MAE, RMSE, R² va siljish |
| [importance.csv](results/importance.csv) va [ablations.csv](results/ablations.csv) | Belgilarni aralashtirish va olib tashlash tajribalari |
| [holdout_predictions.csv](results/holdout_predictions.csv) | 12 mustaqil namoyish kuzatuvining kirishlari va natijalari |
| [test_predictions.csv](results/test_predictions.csv) va [split.csv](results/split.csv) | 833 test prognozi va barcha qatorlarning bo‘linish manifesti |

Python 3.14 va Node.js bilan:

```bash
python3.14 -m venv .venv
source .venv/bin/activate
pip install -r ml/requirements.txt
python ml/experiment.py
python ml/predict.py
python ml/predict.py mening_olchovlarim.csv > prognoz.csv
node scripts/verify-model.cjs
```

Yangi CSV uchun ustunlar `Sex,Length,Diameter,Height,Whole_weight,Shucked_weight,Viscera_weight,Shell_weight`. `id` ixtiyoriy. JavaScript tekshiruvi Androidda ishlatiladigan prognoz funksiyasini 833 test va 12 namoyish prognozi bo‘yicha Python bilan solishtiradi.

APK yig‘ish uchun JDK 17+, Android SDK platformasi 35, Build Tools 35.0.0 va zip kerak. `JAVA_HOME` va `ANDROID_SDK_ROOT` qiymatlarini belgilang, keyin:

```bash
bash scripts/build-apk.sh
```

Yig‘ish skripti `dist/Abalone-Rings-v1.0.0.apk` faylini chiqaradi va imzosini tekshiradi. Mahalliy yig‘ishda debug kaliti standart tanlov. O‘z kalitingiz uchun `ABALONE_KEYSTORE`, `ABALONE_KEY_ALIAS`, `ABALONE_STORE_PASSWORD` va `ABALONE_KEY_PASSWORD` o‘zgaruvchilari mavjud.

## Dataset manbasi

Nash, W., Sellers, T., Talbot, S., Cawthorn, A., & Ford, W. (1994). *Abalone*. UCI Machine Learning Repository. [Rasmiy dataset](https://archive.ics.uci.edu/dataset/1/abalone) · [DOI 10.24432/C55C7W](https://doi.org/10.24432/C55C7W) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Repozitoriydagi `data/abalone.data` UCI arxividan o‘z holicha olingan. CSV jadvallari, model va grafiklar shu ma’lumotlardan hosil qilingan.
