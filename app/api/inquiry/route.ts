import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { Resend } from "resend";
import { getSupabaseConfig } from "@/lib/supabase/public";

function escapeHtml(value: string): string {
    return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const name = String(body.name ?? "").trim();
        const email = String(body.email ?? "").trim();
        const phone = body.phone ? String(body.phone).trim() : "";
        const company = body.company ? String(body.company).trim() : "";
        const project_slug = body.project_slug ? String(body.project_slug).trim() : "";
        const message = String(body.message ?? "").trim();

        // Validation
        if (!name || !email || !message) {
            return NextResponse.json(
                { error: "이름, 이메일, 문의 내용은 필수 항목입니다." },
                { status: 400 }
            );
        }

        // Email validation
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
            return NextResponse.json(
                { error: "올바른 이메일 주소를 입력해주세요." },
                { status: 400 }
            );
        }

        // Best-effort persist to the database.
        let dbSaved = false;
        try {
            const { url, key } = getSupabaseConfig();
            const supabase = createClient(url, key);
            const { error: dbError } = await supabase.from("inquiries").insert([
                {
                    name,
                    email,
                    phone: phone || null,
                    company: company || null,
                    project_slug: project_slug || null,
                    message,
                    status: "pending",
                },
            ]);
            if (dbError) {
                console.error("Inquiry DB insert skipped:", dbError.message);
            } else {
                dbSaved = true;
            }
        } catch (dbException) {
            console.error("Inquiry DB insert exception:", dbException);
        }

        // Send email notification using Resend (always inspect { error } — SDK v6 does not throw).
        const resendApiKey = process.env.RESEND_API_KEY;
        const fromEmail = process.env.RESEND_FROM_EMAIL || "Design4Public <noreply@design4public.com>";
        const toEmail = process.env.INQUIRY_TO_EMAIL || "d4p@design4public.com";
        let emailSent = false;

        if (resendApiKey) {
            try {
                const resend = new Resend(resendApiKey);
                const safeName = escapeHtml(name);
                const safeEmail = escapeHtml(email);
                const safePhone = escapeHtml(phone);
                const safeCompany = escapeHtml(company);
                const safeMessage = escapeHtml(message);
                const safeSlug = escapeHtml(project_slug);

                const projectInfo = project_slug
                    ? `<tr><td style="padding: 8px 0; color: #666;">관련 프로젝트:</td><td style="padding: 8px 0;"><a href="https://www.design4public.com/projects/${encodeURIComponent(project_slug)}" style="color: #4a7c59;">${safeSlug}</a></td></tr>`
                    : "";

                const { data: sendData, error: sendError } = await resend.emails.send({
                    from: fromEmail,
                    to: [toEmail],
                    replyTo: email,
                    subject: `[D4P 문의] ${name}님의 새로운 문의가 도착했습니다`,
                    html: `
                        <!DOCTYPE html>
                        <html>
                        <head>
                            <meta charset="utf-8">
                            <title>새로운 문의</title>
                        </head>
                        <body style="font-family: 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
                            <div style="background: linear-gradient(135deg, #4a7c59 0%, #6b9b7a 100%); padding: 30px; border-radius: 12px 12px 0 0;">
                                <h1 style="color: white; margin: 0; font-size: 24px;">📬 새로운 문의가 도착했습니다</h1>
                            </div>
                            <div style="background: #f9fafb; padding: 30px; border: 1px solid #e5e7eb; border-top: none; border-radius: 0 0 12px 12px;">
                                <table style="width: 100%; border-collapse: collapse;">
                                    <tr><td style="padding: 8px 0; color: #666; width: 100px;">이름:</td><td style="padding: 8px 0; font-weight: 600;">${safeName}</td></tr>
                                    <tr><td style="padding: 8px 0; color: #666;">이메일:</td><td style="padding: 8px 0;"><a href="mailto:${safeEmail}" style="color: #4a7c59;">${safeEmail}</a></td></tr>
                                    ${phone ? `<tr><td style="padding: 8px 0; color: #666;">연락처:</td><td style="padding: 8px 0;">${safePhone}</td></tr>` : ""}
                                    ${company ? `<tr><td style="padding: 8px 0; color: #666;">회사/기관:</td><td style="padding: 8px 0;">${safeCompany}</td></tr>` : ""}
                                    ${projectInfo}
                                </table>
                                <div style="margin-top: 20px; padding: 20px; background: white; border-radius: 8px; border: 1px solid #e5e7eb;">
                                    <h3 style="margin: 0 0 12px 0; color: #4a7c59; font-size: 14px;">문의 내용</h3>
                                    <p style="margin: 0; white-space: pre-wrap;">${safeMessage}</p>
                                </div>
                                <div style="margin-top: 20px; padding-top: 20px; border-top: 1px solid #e5e7eb; font-size: 12px; color: #666;">
                                    <p style="margin: 0;">이 이메일은 Design4Public 웹사이트의 문의 폼을 통해 자동으로 발송되었습니다.</p>
                                    <p style="margin: 8px 0 0 0;">답장하기: 이 이메일에 바로 답장하시면 ${safeEmail}로 전송됩니다.</p>
                                </div>
                            </div>
                        </body>
                        </html>
                    `,
                });

                if (sendError) {
                    console.error("Resend email send failed:", sendError);
                } else {
                    emailSent = true;
                    console.log("Email notification sent successfully:", sendData?.id);
                }
            } catch (emailError) {
                console.error("Email send exception:", emailError);
            }
        } else {
            console.log("New inquiry received (email not configured):", {
                name,
                email,
                phone,
                company,
                project_slug,
                message: message.substring(0, 100) + "...",
            });
        }

        if (!dbSaved && !emailSent && resendApiKey) {
            return NextResponse.json(
                { error: "문의 접수 중 오류가 발생했습니다. 잠시 후 다시 시도해주세요." },
                { status: 500 }
            );
        }

        return NextResponse.json({ success: true, emailSent });
    } catch (error) {
        console.error("Inquiry API error:", error);
        return NextResponse.json(
            { error: "서버 오류가 발생했습니다. 다시 시도해주세요." },
            { status: 500 }
        );
    }
}
