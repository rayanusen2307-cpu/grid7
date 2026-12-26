# GRID 7

Концепт 3D-автосалона: тёмный гараж, светлая студия, каталог. Салон вымышленный, формы ничего не отправляют.

```
npm install
npm run dev      # разработка, http://localhost:3000
npm run build && npm start
npm test         # формула рассрочки
```

- `lib/cars.ts`: все данные машин, цвета, позы камеры, авторы моделей.
- `lib/three/showroom.ts`: сцена, камера, переходы. `garage.ts`: гараж и свет. `materials.ts`: краска, карбон, стекло.
- `tools/check.mjs <url> <flow|layout|load|nogl|touch|weak|perf>`: проверка собранного сайта в Chrome.
- `tools/snap.mjs <url>`: переснять заставки и карточки после изменений в сцене.
- `tools/build-models.mjs <папка исходников> <id>`, затем `tools/bake-shadows.mjs <id>`: пересобрать модель. Какие исходники нужны, видно в `tools/models.config.mjs`.

Адреса: `/#senna` машина в гараже, `/#senna/studio` студия, `?nogl` вид без WebGL.

## Модели

Все по лицензии [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Изменения: реальный масштаб, упрощение и сжатие, новые материалы и цвета, номерные знаки убраны.

- [Mclaren 720s](https://sketchfab.com/3d-models/ac20678eb5fc451a98de7ae6b42e66c7), Andrew Deltoro
- [2016 Aston Martin Vulcan](https://sketchfab.com/3d-models/c5f6b96a6c1c45e7b8d9de7b61fac547), Naitik-choudhary
- [McLaren Senna](https://sketchfab.com/3d-models/42a67f79f3d64ba58c7746b6d48d0ab7), LiteBeet
- [Lamborghini huracan](https://sketchfab.com/3d-models/dc5d8c922ada44cc87d4bd4f7d147929), jkazulyblanco
- [Bugatti Chiron Sport](https://sketchfab.com/3d-models/1d1da07ee9dd4324a3b3f1572153a3ab), syn
- [Chevrolet Corvette (C7)](https://sketchfab.com/3d-models/2b509d1bce104224b147c81757f6f43a), Martin Trafas
- [Pagani Huaryra](https://sketchfab.com/3d-models/9459144183d84434aabb592e540be03d), unleasharun

Шрифт Unbounded, лицензия OFL. Салон вымышленный и не связан с производителями машин.

Сборка для GitHub Pages: `NEXT_PUBLIC_BASE=/grid7 npm run build`, результат в папке `out`.
