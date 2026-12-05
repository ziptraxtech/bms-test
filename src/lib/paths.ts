// The app is served under a base path (https://zipsureai.com/cybersafe). Next.js adds it to <Link> and
// router.push, but not to fetch() or plain <a href>, so client code builds those URLs with withBase().
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "/cybersafe";
export const withBase = (path: string) => `${BASE_PATH}${path}`;
