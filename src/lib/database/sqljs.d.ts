declare module 'sql.js' {
  export default function initSqlJs(options?: { locateFile?: (file: string) => string }): Promise<unknown>;
}
