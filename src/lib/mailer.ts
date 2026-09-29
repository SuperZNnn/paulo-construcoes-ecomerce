import nodemailer from 'nodemailer';

const transporter = nodemailer.createTransport({
    service: 'gmail',

    auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASSWORD,
    },
    tls: {
        rejectUnauthorized:
            process.env.NODE_ENV !== 'production' ? false : true,
    },
});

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
        await transporter.sendMail({
            from: `"Paulo Construções <${process.env.SMTP_USER}>"`,
            to,
            subject: title,
            html: message,
        });

        return { success: true, info: null };
    } catch (err) {
        return { success: false, info: err };
    }
};
