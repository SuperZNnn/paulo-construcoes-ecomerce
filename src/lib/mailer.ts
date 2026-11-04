import nodemailer from 'nodemailer';

const tls = {
    rejectUnauthorized: process.env.NODE_ENV !== 'production' ? false : true,
};

// Conta da loja (SMTP_USER): usada para os e-mails enviados aos clientes.
const clientTransporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASSWORD,
    },
    tls,
});

// Conta dev (SMTP_DEV_USER): usada para as notificações enviadas à loja.
const storeTransporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.SMTP_DEV_USER,
        pass: process.env.SMTP_DEV_PASSWORD,
    },
    tls,
});

type SendEmailParams = {
    message: string;
    title: string;
} & (
    | {
          /** true: envia para a loja (LOJA_EMAIL) usando a conta dev. */
          toLoja: true;
          /** Opcional: por padrão vai para LOJA_EMAIL. */
          to?: string;
      }
    | {
          /** false/indefinido: envia para o cliente usando o SMTP da loja. */
          toLoja?: false;
          to: string;
      }
);

export const sendEmail = async ({
    message,
    title,
    to,
    toLoja,
}: SendEmailParams) => {
    try {
        const transporter = toLoja ? storeTransporter : clientTransporter;
        const fromUser = toLoja
            ? process.env.SMTP_DEV_USER
            : process.env.SMTP_USER;
        const recipient = toLoja ? (to ?? process.env.LOJA_EMAIL) : to;

        if (!recipient) throw new Error('Destinatário do e-mail não definido.');

        await transporter.sendMail({
            from: `"Paulo Construções <${fromUser}>"`,
            to: recipient,
            subject: title,
            html: message,
        });

        return { success: true, info: null };
    } catch (err) {
        return { success: false, info: err };
    }
};
