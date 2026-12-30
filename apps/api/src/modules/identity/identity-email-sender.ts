import type { Transporter } from "nodemailer";
import type SMTPTransport from "nodemailer/lib/smtp-transport/index.js";

export interface IdentityEmailSender {
  sendVerificationEmail(email: string, verificationUrl: string): Promise<void>;
  sendPasswordResetEmail(email: string, resetUrl: string): Promise<void>;
}

export class IdentityEmailDeliveryError extends Error {
  constructor(options?: ErrorOptions) {
    super("Identity email delivery failed.", options);
    this.name = "IdentityEmailDeliveryError";
  }
}

export class SmtpIdentityEmailSender implements IdentityEmailSender {
  constructor(
    private readonly transporter: Transporter<SMTPTransport.SentMessageInfo>,
    private readonly from: string,
  ) {}

  async sendVerificationEmail(
    email: string,
    verificationUrl: string,
  ): Promise<void> {
    await this.send({
      to: email,
      subject: "Verify your English Learning Platform account",
      text: `Verify your email address: ${verificationUrl}\nThis link expires in 24 hours.`,
      html: `<p>Verify your email address to activate your account.</p><p><a href="${escapeHtml(verificationUrl)}">Verify email</a></p><p>This link expires in 24 hours.</p>`,
    });
  }

  async sendPasswordResetEmail(
    email: string,
    resetUrl: string,
  ): Promise<void> {
    await this.send({
      to: email,
      subject: "Reset your English Learning Platform password",
      text: `Reset your password: ${resetUrl}\nThis link expires in 1 hour. If you did not request this, you can ignore this email.`,
      html: `<p>A password reset was requested for your account.</p><p><a href="${escapeHtml(resetUrl)}">Reset password</a></p><p>This link expires in 1 hour. If you did not request this, you can ignore this email.</p>`,
    });
  }

  private async send(message: {
    to: string;
    subject: string;
    text: string;
    html: string;
  }): Promise<void> {
    try {
      await this.transporter.sendMail({ from: this.from, ...message });
    } catch (error) {
      throw new IdentityEmailDeliveryError({ cause: error });
    }
  }
}

export class UnavailableIdentityEmailSender implements IdentityEmailSender {
  async sendVerificationEmail(): Promise<void> {
    throw new IdentityEmailDeliveryError();
  }

  async sendPasswordResetEmail(): Promise<void> {
    throw new IdentityEmailDeliveryError();
  }
}

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    switch (character) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      case "'":
        return "&#39;";
      default:
        return character;
    }
  });
}
