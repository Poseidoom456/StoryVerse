import { queries } from '../lib/db.mjs';

const nickname = process.argv[2]?.trim().normalize('NFKC').toLowerCase();
if (!nickname) {
  console.error('StoryVerse-д бүртгүүлсэн хочоо бичнэ үү. Жишээ: npm run admin -- nomiin_altan');
  process.exitCode = 1;
} else {
  const result = queries("UPDATE users SET role = 'admin' WHERE nickname_key = ? AND (password IS NOT NULL OR google_sub IS NOT NULL)").run(nickname);
  if (result.changes) {
    console.log('Админы эрх олголоо. Сайт дээр /admin хуудсыг шинэчилнэ үү.');
  } else {
    console.error('Ийм хочтой бүртгэл олдсонгүй. Профайл дээрх @-ийн дараах хочийг шалгана уу.');
    process.exitCode = 1;
  }
}
