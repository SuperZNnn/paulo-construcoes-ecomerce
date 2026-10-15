// pagarme.d.ts (na raiz do projeto ou na pasta types/)

declare module 'pagarme' {
  const pagarme: {
    client: {
      connect(options: { encryption_key?: string; api_key?: string }): Promise<any>;
    };
    [key: string]: any;
  };
  export default pagarme;
}