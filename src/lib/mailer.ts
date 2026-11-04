import nodemailer from 'nodemailer';

const tls = {
    rejectUnauthorized: process.env.NODE_ENV !== 'production' ? false : true,
};

// Conta usada para os e-mails enviados aos clientes.
const clientTransporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASSWORD,
    },
    tls,
});

// Conta usada para as notificações enviadas para a loja (LOJA_EMAIL).
const hasDevAccount =
    !!process.env.SMTP_DEV_USER && !!process.env.SMTP_DEV_PASSWORD;

const storeTransporter = hasDevAccount
    ? nodemailer.createTransport({
          service: 'gmail',
          auth: {
              user: process.env.SMTP_DEV_USER,
              pass: process.env.SMTP_DEV_PASSWORD,
          },
          tls,
      })
    : clientTransporter;

const isStoreEmail = (to: string) =>
    !!process.env.LOJA_EMAIL &&
    to.trim().toLowerCase() === process.env.LOJA_EMAIL.trim().toLowerCase();

export const sendEmail = async ({
    message,
    title,
    to,
}: {
    message: string;
    title: string;
    to: string;
}) => {
    try {
        const toStore = isStoreEmail(to);

        const transporter = toStore ? storeTransporter : clientTransporter;
        const fromUser =
            toStore && hasDevAccount
                ? process.env.SMTP_DEV_USER
                : process.env.SMTP_USER;

        await transporter.sendMail({
            from: `"Paulo Construções <${fromUser}>"`,
            to,
            subject: title,
            html: message,
        });

        return { success: true, info: null };
    } catch (err) {
        return { success: false, info: err };
    }
};
