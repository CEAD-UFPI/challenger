import crypto from "crypto";
import fs from "fs";
import multer from "multer";
import path from "path";
import { env } from "../config/env";
import { AppError } from "../utils/AppError";

// Tipos aceitos e a assinatura (primeiros bytes) que o arquivo precisa ter
const ALLOWED: Record<string, { ext: string; magic: number[] }> = {
  "application/pdf": { ext: ".pdf", magic: [0x25, 0x50, 0x44, 0x46] }, // %PDF
  "image/jpeg": { ext: ".jpg", magic: [0xff, 0xd8, 0xff] },
  "image/png": { ext: ".png", magic: [0x89, 0x50, 0x4e, 0x47] },
};

fs.mkdirSync(env.UPLOAD_DIR, { recursive: true });

export const receiptUpload = multer({
  storage: multer.diskStorage({
    destination: env.UPLOAD_DIR,
    // Nome aleatório: nunca usa o nome enviado pelo cliente no disco
    filename: (_req, file, cb) => cb(null, `${crypto.randomUUID()}${ALLOWED[file.mimetype].ext}`),
  }),
  limits: { fileSize: env.MAX_UPLOAD_MB * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED[file.mimetype]) return cb(null, true);
    cb(new AppError("Formato não permitido. Envie PDF, JPG ou PNG.", 400));
  },
});

export const uploadPath = (fileName: string) => path.join(env.UPLOAD_DIR, path.basename(fileName));

export const removeUpload = (fileName?: string | null) => {
  if (fileName) fs.promises.unlink(uploadPath(fileName)).catch(() => {});
};

// O tipo declarado pelo navegador pode ser forjado: confere o conteúdo real
export const assertFileSignature = async (file: Express.Multer.File) => {
  const expected = ALLOWED[file.mimetype]?.magic;
  const handle = await fs.promises.open(file.path, "r");
  try {
    const buf = Buffer.alloc(expected?.length ?? 0);
    await handle.read(buf, 0, buf.length, 0);
    if (!expected || !expected.every((b, i) => buf[i] === b)) {
      throw new AppError("O conteúdo do arquivo não corresponde a um PDF, JPG ou PNG válido.", 400);
    }
  } finally {
    await handle.close();
  }
};
