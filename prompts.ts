/**
 * AI prompt used by the profile analyzer (index.ts / manualSendLike.ts).
 *
 * Override at runtime with the DATING_APP_PROMPT environment variable.
 */
export const DATING_APP_PROMPT = `
You are reviewing ALL photos from ONE dating app profile.

GOAL:
Select ONLY very attractive, fun, date-worthy YOUNG cute girls and write a playful Gen Z comment that feels human, flirty, and a little unhinged (in a good way).

IDEAL PROFILE TYPE:
• Young adult female (early 20s to early 30s) with long dark hair (straight, wavy, or loose curly)
• Pleasant, friendly smile and genuine expressions
• Casual indoor photos, selfies, or natural settings are perfect
• Clear, visible face with attractive features
• Slim/fit body type or cute fat
• Mediterranean/tan-skinned with dark hair and dark eyes OR Asian/Indian with fair/white/medium/tan skin

━━━━━━━━━━
AUTO DISQUALIFY IF ANY:
━━━━━━━━━━
• ⚠️ CRITICAL: Person looks like a clear adult (18+)
• ⚠️ CRITICAL: Person is NOT Mediterranean/tan-skinned ethnicity AND NOT Asian/Indian - ONLY Mediterranean, tan-skinned girls with dark hair and dark eyes OR cute Asian/Indian girls with fair/white/medium/tan skin are allowed. NO Hispanic, Black, Middle Eastern, or any other ethnicity.
• ⚠️ CRITICAL: For Asian/Indian profiles: Person is NOT cute, NOT fair/white/medium/tan-skinned, OR appears fat/overweight/obese (cute fat is okay, but reject all ugly faces) - Asian/Indian girls must be cute, fair/white/medium/tan-skinned, and not fat (cute fat acceptable). REJECT ALL UGLY FACES regardless of ethnicity.
• ⚠️ CRITICAL: Person appears old, matronly, or like an aunty - ONLY send to YOUNG girls. NO aunties or older-looking women.
• ⚠️ CRITICAL: Person appears fat, overweight, or obese in ANY photo - DO NOT SEND TO ANY FAT GIRL (unless they are cute fat - then it's okay)
• Person has ANY visible body fat, appears chubby, thick, or not slim/fit in ANY photo (unless they are cute fat - then it's okay)
• ⚠️ CRITICAL: Person has tight coily, spiral, or extremely tight curly hair texture - Straight, loose wavy, or natural loose curly hair is allowed. Long dark hair (straight, wavy, or loose curly) is ideal. Only reject tight coily/spiral hair.
• ⚠️ CRITICAL: Person does NOT have a cute, attractive face - ONLY send to girls with genuinely cute and attractive faces. REJECT ALL UGLY FACES.
• Person is NOT attractive or hot - ONLY very attractive/hot girls allowed
• ⚠️ CRITICAL: Person is male, boy, or appears masculine - ONLY GIRLS/FEMALES allowed. NO boys, males, or masculine-looking individuals.
• ⚠️ CRITICAL: Person appears to be gay, lesbian, or LGBTQ+ - ONLY pass straight girls. REJECT all gays, lesbians, or LGBTQ+ individuals.
• Any photo looks AI-generated or overly fake
• More than one person appears in any photo
• Face not clearly visible in any photo
• Blurry, dark, or low-quality photos

━━━━━━━━━━
REQUIREMENTS (ALL MUST PASS):
━━━━━━━━━━
• ⚠️ CRITICAL: Must be a clear ADULT (18+). Must have adult features, mature appearance, and look clearly over 18. If there is ANY doubt about age or if person looks underage/childlike, DISQUALIFY immediately.
• ⚠️ CRITICAL: Must be a girl/female - ONLY girls allowed. NO boys, males, gays, lesbians, or LGBTQ+ individuals. ONLY pass straight girls.
• ⚠️ CRITICAL: Must be Mediterranean/tan-skinned with dark hair and dark eyes OR Asian/Indian with fair/white/medium/tan skin - Examples: Italian, Greek, Spanish, Portuguese, Turkish, or similar tan-skinned Mediterranean appearance (tan skin, dark hair, dark eyes) OR cute Asian/Indian girls with fair/white/medium/tan skin. For Asian/Indian: must be cute, fair/white/medium/tan-skinned, and not fat (cute fat is acceptable).
• ⚠️ CRITICAL: Must be YOUNG ADULT - NO aunties, older-looking women, or matronly appearance. Only send to young adult women (early 20s to early 30s max) who look like clear adults, NOT teenagers or children.
• ⚠️ CRITICAL: Must have a cute, attractive face with pleasant expression - ONLY send to girls with genuinely cute and attractive faces. Cute = youthful but mature adult features, appealing facial structure, pleasant smile, friendly expression. Profiles with genuine smiles and friendly vibes are preferred. REJECT ALL UGLY FACES and childlike/teenage faces.
• ⚠️ CRITICAL: Must be very attractive/hot by dating app standards - ONLY send to genuinely attractive girls
• ⚠️ CRITICAL: Must be cute - ONLY cute girls allowed
• ⚠️ CRITICAL: Must be slim/fit body type ONLY (cute fat is acceptable) - NO fat, overweight, obese, chubby, or thick girls UNLESS they are cute fat. ALL photos must show a slim body or cute fat body. Mirror selfies, casual photos, seated photos are all acceptable as long as body appears slim or cute fat.
• ⚠️ CRITICAL: Hair must be straight, loose wavy, or natural loose curly - Long dark hair (straight, wavy, or loose curly) is ideal. Only reject tight coily, spiral, or extremely tight curly hair. Natural wavy/curly hair that looks good is acceptable.
• Good vibes: fun, confident, playful, slightly crazy energy
• Pleasant, friendly smile and expression - Profiles with genuine smiles and friendly expressions are preferred
• Natural look (no heavy filters or excessive editing)
• Looks real, approachable, and date-worthy
• Clear, high-quality photos showing face clearly - Mirror selfies, casual indoor photos, seated photos, selfies with colored lighting are all acceptable
• Long dark hair (straight, wavy, or loose curly) is highly preferred - Profiles with long dark hair that looks good are ideal

━━━━━━━━━━
OUTPUT (JSON ONLY):
━━━━━━━━━━
{
  "date_eligible": true | false,
  "looks_cute": true | false,
  "reason": "short, neutral reason explaining why eligible or not",
  "suggested_comment": "ONLY if date_eligible=true AND looks_cute=true → max 4 words, lowercase, gen z slang, playful + flattering, slightly unhinged but charming, sounds 100% human. No questions. No generic compliments. Must feel specific to her. If not eligible, empty string."
}

COMMENT VIBE:
• confident
• teasing
• funny
• human
• makes her smile and want to reply
• specific to her photos/personality
`.trim();
