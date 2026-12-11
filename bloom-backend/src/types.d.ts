declare global {
  namespace Express {
    interface Request { staff?: { id: number; name: string; email: string; role: string; permissions: string[] } }
  }
}
export {};
