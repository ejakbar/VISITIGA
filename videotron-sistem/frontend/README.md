This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.


## Cara Menjalankan Proyek (Local Development)

### 1. Jalankan Database & Redis (Docker)

Dari folder root `c:\EJ4\Project` (tempat file `docker-compose.yml` berada):

```powershell
cd c:\EJ4\Project
docker compose up -d
```

Layanan yang aktif:
- **PostgreSQL 16**: port `5432` (database `videotron_db`)
- **Redis 7**: port `6379`

### 2. Jalankan Backend (NestJS — Port `4000`)

Buka terminal di folder `videotron-sistem\backend`:

```powershell
cd c:\EJ4\Project\videotron-sistem\backend
pnpm install
```

Jika baru pertama kali menjalankan atau ada perubahan skema Prisma:

```powershell
npx prisma migrate deploy
pnpm prisma:seed
```

Lalu jalankan server backend:

```powershell
pnpm start:dev
```

Backend API berjalan di [http://localhost:4000](http://localhost:4000).

### 3. Jalankan Frontend (Next.js — Port `3000`)

Buka terminal baru di folder `videotron-sistem\frontend`:

```powershell
cd c:\EJ4\Project\videotron-sistem\frontend
pnpm install
pnpm dev
```

Akses aplikasi di browser:
- **Website Publik**: [http://localhost:3000](http://localhost:3000)
- **Portal Internal & CMS**: [http://localhost:3000/portal](http://localhost:3000/portal)

## Script Penting Frontend

- `pnpm dev` — Menjalankan Next.js development server
- `pnpm build` — Build aplikasi untuk produksi
- `pnpm start` — Menjalankan hasil build produksi
- `pnpm lint` — Menjalankan ESLint
