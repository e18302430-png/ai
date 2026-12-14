---
name: rapier-physics-bake
description: Real rigid-body physics (falling cards, piles of PDFs, chat bubbles colliding) for Remotion using the Rapier engine, pre-baked deterministically to per-frame keyframes. Use when a shot needs believable physical motion; not for every shot.
---
# فيزيا Rapier لـ Remotion

ليه مش react-three-rapier مباشرة؟ بيمشي الفيزيا real-time، وRemotion بيرندر الفريمات متوازية وبغير ترتيب، فكل فريم هيطلع مختلف. الحل: **نحسب المحاكاة مرة واحدة بخطوة ثابتة من فريم ٠** ونحفظ مكان/دوران كل جسم لكل فريم في JSON، والكومبوزيشن يقرا الفريم بتاعه.

`cd tawaqqa/video && npm i -D @dimforge/rapier2d-compat` ثم `node tools/rapier_bake.mjs <scene.json> <out.json>`
(لـ 3D: `@dimforge/rapier3d-compat` + `@remotion/three`، ونفس فكرة الـ bake.)
القاعدة: الفيزيا بتخدم الحكاية (ركام، وقعة، زحمة)، مش زينة. مرة أو اتنين في الفيديو.
