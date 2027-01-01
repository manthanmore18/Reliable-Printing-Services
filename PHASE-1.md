# Phase 1: setup and database

## 1. Create the project (Node 20.9 or newer)
    npx create-next-app@latest print-shop --ts --tailwind --eslint --app --src-dir --import-alias "@/*"
    cd print-shop
    npm install @supabase/supabase-js @supabase/ssr server-only pdf-lib exceljs

## 2. Copy these files into print-shop, keeping the same folders
    .env.example
    supabase/schema.sql
    src/lib/supabase-admin.ts
    src/app/api/health/route.ts

## 3. Set up Supabase
1. supabase.com > New project (region: Mumbai).
2. SQL Editor > paste all of supabase/schema.sql > Run.
3. Authentication > Users > Add user (your email and a strong password).
4. Authentication > sign-in settings > turn OFF new user sign-ups.
5. Project Settings > API Keys: copy the URL, publishable key and secret key.

## 4. Run
    cp .env.example .env.local      (Windows: copy .env.example .env.local)
Fill in the four values, then:
    npm run dev
Open http://localhost:3000/api/health. Success looks like:
    {"ok":true,"rate":2,"closing_time":"22:30:00"}
