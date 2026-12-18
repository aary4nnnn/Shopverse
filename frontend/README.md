# React + Vite

## Merchant dashboard

Sign in with a merchant account and open `/merchant/dashboard`. The existing
`/merchant` entry redirects to the same overview. Products, orders and coupons
remain accessible from the merchant sidebar; customer accounts cannot access
these routes.

The overview loads all pages from the existing merchant-owned product API before
displaying totals, active/archived counts, restocking alerts and active inventory
value. Archived products do not contribute to restocking or inventory value.
Products with one to five units are low stock; zero units is out of stock.
Failed or incomplete requests show an error with a retry action instead of
partial statistics. Product thumbnails use the catalogue's broken-image fallback.

Focused checks:

```powershell
npm test -- tests\unit\merchantDashboard.test.jsx tests\unit\auth.test.jsx
npm run lint
npm run build
```

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.
