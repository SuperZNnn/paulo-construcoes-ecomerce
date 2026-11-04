// SEGURANÇA: textos vindos do usuário (nome, e-mail) agora passam por
// escapeHtml / encodeURIComponent. Antes um nome como
// `<a href="https://golpe">Clique aqui</a>` virava HTML no e-mail enviado
// pela conta oficial da loja (phishing com a sua marca).
import { escapeHtml } from './security';

export const RegisterUserEmail = ({
    name,
    token,
    id,
    params,
}: {
    name: string;
    token: string;
    id: string;
    params?: string;
}) => `<html>
<body style="margin:0; padding:0;">

<table width="100%" cellpadding="0" cellspacing="0" style="background-color: #3b3f8c; background-position: center; background-size: cover;">
  <tr>
    <td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="padding: 20px;">
        <tr>
          <td align="center">
            <img src="https://oyim-monit-photos.s3.sa-east-1.amazonaws.com/email_assets/paulo_logo.png"
              width="200"
              style="display:block; filter: drop-shadow(0px 0px 10px rgba(218,218,218,1));">
          </td>
        </tr>

        <tr>
          <td align="center" style="padding-top: 10px;">
            <div style="font-family: Arial, sans-serif; font-size: 20px; background-color: rgba(218,218,218,0.7); padding: 8px; border-radius: 5px;">
              REGISTRE-SE
            </div>
          </td>
        </tr>

        <tr>
          <td align="center" style="padding-top: 10px;">
            <div style="font-family: Arial, sans-serif; font-size: 14px; background-color: rgba(218,218,218,0.7); padding: 10px; border-radius: 5px; max-width: 500px;">
              Olá ${escapeHtml(name)}, para continuar seu processo de registro por favor clique no botão abaixo, caso contrário basta ignorar esse e-mail. (Link válido por 10 minutos)
            </div>
          </td>
        </tr>

        <tr>
          <td align="center" style="padding-top: 20px;">
            <a href="${process.env.NEXT_PUBLIC_APP_URL}/token/authorize/register?token=${token}&id=${id}${params ? `&more=${encodeURIComponent(params)}` : ''}"
              style="background-color:#f23545; color:#f2f2f2; text-decoration:none; padding:12px 25px; font-family: Arial, sans-serif; font-weight:bold; border-radius:5px; display:inline-block;">
              Continuar com registro
            </a>
          </td>
        </tr>

      </table>

    </td>
  </tr>
</table>

</body>
</html>`;

export const NewOrder = ({
    id,
    diffMessage,
    diffTitle,
}: {
    id: string;
    diffMessage?: string;
    diffTitle?: string;
}) => `<html>
<body style="margin:0; padding:0;">

<table width="100%" cellpadding="0" cellspacing="0" style="background-color: #3b3f8c; background-position: center; background-size: cover;">
  <tr>
    <td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="padding: 20px;">
        <tr>
          <td align="center">
            <img src="https://oyim-monit-photos.s3.sa-east-1.amazonaws.com/email_assets/paulo_logo.png"
              width="200"
              style="display:block; filter: drop-shadow(0px 0px 10px rgba(218,218,218,1));">
          </td>
        </tr>

        <tr>
          <td align="center" style="padding-top: 10px;">
            <div style="font-family: Arial, sans-serif; font-size: 20px; background-color: rgba(218,218,218,0.7); padding: 8px; border-radius: 5px;">
              ${diffTitle ?? 'NOVO PEDIDO!'}
            </div>
          </td>
        </tr>

        <tr>
          <td align="center" style="padding-top: 10px;">
            <div style="font-family: Arial, sans-serif; font-size: 14px; background-color: rgba(218,218,218,0.7); padding: 10px; border-radius: 5px; max-width: 500px;">
              ${diffMessage ?? 'ATENÇÃO, Novo pedido para ser analisado!'}
            </div>
          </td>
        </tr>

        <tr>
          <td align="center" style="padding-top: 20px;">
            <a href="${process.env.NEXT_PUBLIC_ADMIN_URL}/dashboard/a/pedidos_ver?order=${id}"
              style="background-color:#f23545; color:#f2f2f2; text-decoration:none; padding:12px 25px; font-family: Arial, sans-serif; font-weight:bold; border-radius:5px; display:inline-block;">
              GERENCIAR
            </a>
          </td>
        </tr>

      </table>

    </td>
  </tr>
</table>

</body>
</html>`;

export const ResetPasswordEmail = ({
    name,
    token,
    email,
    id,
    params,
}: {
    name: string;
    token: string;
    id: string;
    email: string;
    params?: string;
}) => `<html>
<body style="margin:0; padding:0;">

<table width="100%" cellpadding="0" cellspacing="0" style="background-color: #3b3f8c; background-position: center; background-size: cover;">
  <tr>
    <td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="padding: 20px;">
        <tr>
          <td align="center">
            <img src="https://oyim-monit-photos.s3.sa-east-1.amazonaws.com/email_assets/paulo_logo.png"
              width="200"
              style="display:block; filter: drop-shadow(0px 0px 10px rgba(218,218,218,1));">
          </td>
        </tr>

        <tr>
          <td align="center" style="padding-top: 10px;">
            <div style="font-family: Arial, sans-serif; font-size: 20px; background-color: rgba(218,218,218,0.7); padding: 8px; border-radius: 5px;">
              RECUPERE SUA SENHA
            </div>
          </td>
        </tr>

        <tr>
          <td align="center" style="padding-top: 10px;">
            <div style="font-family: Arial, sans-serif; font-size: 14px; background-color: rgba(218,218,218,0.7); padding: 10px; border-radius: 5px; max-width: 500px;">
              Olá ${escapeHtml(name)}, para redefinir sua senha por favor clique no botão abaixo, caso contrário basta ignorar esse e-mail. (Link válido por 10 minutos)
            </div>
          </td>
        </tr>

        <tr>
          <td align="center" style="padding-top: 20px;">
            <a href="${process.env.NEXT_PUBLIC_APP_URL}/token/authorize/resetpassword?email=${encodeURIComponent(email)}&token=${token}&id=${id}${params ? `&more=${encodeURIComponent(params)}` : ''}"
              style="background-color:#f23545; color:#f2f2f2; text-decoration:none; padding:12px 25px; font-family: Arial, sans-serif; font-weight:bold; border-radius:5px; display:inline-block;">
              Redefina sua senha
            </a>
          </td>
        </tr>

      </table>

    </td>
  </tr>
</table>

</body>
</html>`;

export const OrderStatus = ({
    name,
    token,
    id,
    diffMessage,
    diffTitle,
    cancel,
}: {
    name: string;
    token: string;
    id: string;
    diffMessage?: string;
    diffTitle?: string;
    cancel?: boolean;
}) => `<html>
<body style="margin:0; padding:0;">

<table width="100%" cellpadding="0" cellspacing="0" style="background-color: #3b3f8c; background-position: center; background-size: cover;">
  <tr>
    <td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="padding: 20px;">
        <tr>
          <td align="center">
            <img src="https://oyim-monit-photos.s3.sa-east-1.amazonaws.com/email_assets/paulo_logo.png"
              width="200"
              style="display:block; filter: drop-shadow(0px 0px 10px rgba(218,218,218,1));">
          </td>
        </tr>

        <tr>
          <td align="center" style="padding-top: 10px;">
            <div style="font-family: Arial, sans-serif; font-size: 20px; background-color: rgba(218,218,218,0.7); padding: 8px; border-radius: 5px;">
              ${diffTitle ?? 'PEDIDO CRIADO!'}
            </div>
          </td>
        </tr>

        <tr>
          <td align="center" style="padding-top: 10px;">
            <div style="font-family: Arial, sans-serif; font-size: 14px; background-color: rgba(218,218,218,0.7); padding: 10px; border-radius: 5px; max-width: 500px;">
              ${cancel ? '' : `Olá ${escapeHtml(name)},`} ${diffMessage ?? 'acompanhe seu pedido através do link abaixo!'}
            </div>
          </td>
        </tr>

        <tr>
          <td align="center" style="padding-top: 20px;">
            <a href="${cancel ? `${process.env.NEXT_PUBLIC_ADMIN_URL}/dashboard/a/pedidos_ver?order=${id}` : `${process.env.NEXT_PUBLIC_APP_URL}/order/view?token=${token}&id=${id}`}"
              style="background-color:#f23545; color:#f2f2f2; text-decoration:none; padding:12px 25px; font-family: Arial, sans-serif; font-weight:bold; border-radius:5px; display:inline-block;">
              Gerenciar Compra
            </a>
          </td>
        </tr>

      </table>

    </td>
  </tr>
</table>

</body>
</html>`;
