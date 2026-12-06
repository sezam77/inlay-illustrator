// src/shared/contract/common.ts
function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value))
    return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}
function asRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value : {};
}
function asArray(value) {
  return Array.isArray(value) ? value : [];
}
function trimString(value) {
  return value == null ? "" : String(value).trim();
}
function hasOwn(value, key) {
  return Object.prototype.hasOwnProperty.call(value, key);
}
function jsonClone(value) {
  return value === undefined ? value : JSON.parse(JSON.stringify(value));
}
function clampNumber(value, fallback, min, max) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}
function clampInt(value, fallback, min, max) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
}
function deepMergeOverDefaults(base, patch) {
  const result = jsonClone(base);
  if (!isPlainObject(result) || !isPlainObject(patch))
    return result;
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined)
      continue;
    const current = result[key];
    result[key] = isPlainObject(value) && isPlainObject(current) ? deepMergeOverDefaults(current, value) : jsonClone(value);
  }
  return result;
}
function diffAgainstDefaults(value, defaults) {
  if (isPlainObject(value) && isPlainObject(defaults)) {
    const out = {};
    for (const [key, v] of Object.entries(value)) {
      if (v === undefined)
        continue;
      const d = diffAgainstDefaults(v, defaults[key]);
      if (d !== undefined)
        out[key] = d;
    }
    return Object.keys(out).length ? out : undefined;
  }
  return JSON.stringify(value) === JSON.stringify(defaults) ? undefined : jsonClone(value);
}
// src/shared/contract/data/appearance-catalog.json
var appearance_catalog_default = {
  version: 5,
  id: "character_main_prompt_analysis",
  required_policy: {
    group_key: "always_return_when_applicable",
    value: "select_when_explicit_or_directly_observable",
    unknown: "return_empty_array",
    inference: "forbidden_except_known_character_tag_identification"
  },
  tag_format: {
    analysis: "novelai_space_separated",
    compiled_prompt: "space_separated",
    invalid_tag_policy: "drop"
  },
  evidence_rules: {
    image: [
      "For physical appearance, return only persistent traits clearly visible in the image. Only identity.character_tag may use the character identification policy.",
      "Do not infer physical traits hidden by clothing or cropping; return an empty array for that group.",
      "Do not return expressions, poses, camera, background, lighting, or clothing."
    ],
    text: [
      "For physical appearance, return only traits explicitly stated in the lorebook body. Only identity.character_tag may use the character identification policy.",
      "Do not infer appearance from personality, speech style, occupation, or narrative settings.",
      "Do not expand ambiguous wording into arbitrary Danbooru tags."
    ],
    metadata: [
      "Return only tags explicitly present in the selected metadata prompt or charCaptions.",
      "Do not supplement visual traits from filenames, character names, or external knowledge. Only identity.character_tag may use the character identification policy."
    ]
  },
  groups: [
    {
      id: "identity.character_tag",
      mode: "freeform",
      evidence_modes: [
        "metadata",
        "image",
        "text"
      ],
      selection: {
        type: "single",
        required: false
      },
      description: "For identity.character_tag only, you may use model knowledge to return at most one known existing Danbooru character tag when the designated evidence or scene context clearly identifies that character. Preserve an explicit metadata character tag when applicable. Omit the tag when uncertain, ambiguous, or newly invented. Never fabricate a tag by translating a name, substitute a merely similar character or the character being cosplayed, or return a standalone copyright, artist, or style tag. This permission does not authorize inferring unobserved appearance, clothing, gender, or form differences during evidence analysis; a character tag alone is not physical appearance evidence.",
      allow_unlisted: true
    },
    {
      id: "hair.color",
      mode: "freeform",
      evidence_modes: [
        "metadata",
        "image",
        "text"
      ],
      selection: {
        type: "multi",
        required: true,
        max_tags: 3
      },
      description: "Return only persistent hair color and multicolor structure.",
      allow_unlisted: true
    },
    {
      id: "hair.length",
      mode: "options",
      evidence_modes: [
        "metadata",
        "image",
        "text"
      ],
      selection: {
        type: "single",
        required: true
      },
      description: "Return only one identifiable representative hair-length Danbooru tag.",
      options: [
        {
          id: "bald",
          prompt: "bald"
        },
        {
          id: "very_short_hair",
          prompt: "very short hair"
        },
        {
          id: "short_hair",
          prompt: "short hair"
        },
        {
          id: "medium_hair",
          prompt: "medium hair"
        },
        {
          id: "long_hair",
          prompt: "long hair"
        },
        {
          id: "very_long_hair",
          prompt: "very long hair"
        },
        {
          id: "absurdly_long_hair",
          prompt: "absurdly long hair"
        }
      ]
    },
    {
      id: "hair.style",
      mode: "freeform",
      evidence_modes: [
        "metadata",
        "image",
        "text"
      ],
      selection: {
        type: "multi",
        required: false,
        max_tags: 4
      },
      description: "Return only persistent hairstyles; exclude temporary states caused by wetness, wind, or hand movements.",
      allow_unlisted: true
    },
    {
      id: "head.other",
      mode: "freeform",
      evidence_modes: [
        "metadata",
        "image",
        "text"
      ],
      selection: {
        type: "multi",
        required: false,
        max_tags: 4
      },
      description: "Return only fixed head traits other than hair and eyes. Include horns, animal ears, pointy ears, antennae, and facial markings; exclude hats, glasses, and hair ornaments.",
      allow_unlisted: true
    },
    {
      id: "eyes.color",
      mode: "freeform",
      evidence_modes: [
        "metadata",
        "image",
        "text"
      ],
      selection: {
        type: "multi",
        required: true,
        max_tags: 2
      },
      description: "Return only eye color. Put heterochromia in eyes.structure.",
      allow_unlisted: true
    },
    {
      id: "eyes.structure",
      mode: "freeform",
      evidence_modes: [
        "metadata",
        "image",
        "text"
      ],
      selection: {
        type: "multi",
        required: false,
        max_tags: 2
      },
      description: "Return only persistent iris, pupil, and eye-count traits; exclude expressive eye states.",
      allow_unlisted: true
    },
    {
      id: "body.skin",
      mode: "freeform",
      evidence_modes: [
        "metadata",
        "image",
        "text"
      ],
      selection: {
        type: "multi",
        required: false,
        max_tags: 2
      },
      description: "Return only persistent skin color; exclude lighting, blushing, and stains.",
      allow_unlisted: true
    },
    {
      id: "body.build",
      mode: "freeform",
      evidence_modes: [
        "metadata",
        "image",
        "text"
      ],
      selection: {
        type: "multi",
        required: false,
        max_tags: 2
      },
      description: "Return the corresponding Danbooru tag only when overall body build is clear.",
      allow_unlisted: true
    },
    {
      id: "body.proportions",
      mode: "freeform",
      evidence_modes: [
        "metadata",
        "image",
        "text"
      ],
      selection: {
        type: "multi",
        required: false,
        max_tags: 3
      },
      description: "Return only Danbooru tags for clear, persistent body proportions.",
      allow_unlisted: true
    },
    {
      id: "body.breast_size",
      mode: "options",
      evidence_modes: [
        "metadata",
        "image",
        "text"
      ],
      genders: [
        "female"
      ],
      selection: {
        type: "single",
        required: true
      },
      description: "Select only one when the breasts are visible and their size can be clearly determined.",
      options: [
        {
          id: "small_breasts",
          prompt: "small breasts"
        },
        {
          id: "medium_breasts",
          prompt: "medium breasts"
        },
        {
          id: "large_breasts",
          prompt: "large breasts"
        },
        {
          id: "huge_breasts",
          prompt: "huge breasts"
        },
        {
          id: "gigantic_breasts",
          prompt: "gigantic breasts",
          evidence_modes: [
            "metadata"
          ]
        }
      ]
    },
    {
      id: "body.breast_other",
      mode: "freeform",
      evidence_modes: [
        "metadata",
        "image",
        "text"
      ],
      selection: {
        type: "multi",
        required: false,
        max_tags: 4
      },
      description: "Return only directly supported, persistent breast or chest traits other than size. Exclude clothing, pose, actions and temporary states. Do not infer hidden anatomy. Use body.breast_size for size and marks.distinctive for marks.",
      allow_unlisted: true
    },
    {
      id: "marks.distinctive",
      mode: "freeform",
      evidence_modes: [
        "metadata",
        "image",
        "text"
      ],
      selection: {
        type: "multi",
        required: false,
        max_tags: 4
      },
      description: "Return persistent moles, freckles, scars, tattoos, and birthmarks on body parts other than the head.",
      allow_unlisted: true
    },
    {
      id: "nonhuman.features",
      mode: "freeform",
      evidence_modes: [
        "metadata",
        "image",
        "text"
      ],
      selection: {
        type: "multi",
        required: false,
        max_tags: 4
      },
      description: "Return only persistent nonhuman body structures outside the head, such as wings and tails.",
      allow_unlisted: true
    }
  ]
};
// src/shared/contract/data/default-presets.json
var default_presets_default = {
  DEFAULT_ARTIST_PRESETS: [
    {
      id: "none",
      title: "none",
      prompt: "",
      negativePrompt: "",
      description: "작가 프롬프트를 적용하지 않습니다."
    }
  ],
  LEGACY_BUILTIN_ARTIST_PRESETS: [
    {
      id: "detail_anime_illustration_style",
      title: "v5 검증 그림체",
      prompt: "1.5::artist:hwansang ::, 0.9::artist:solipsist ::, 0.4::artist:natwjeq ::, 0.6::artist:channel (caststation) ::, 1.2::artist:sushispin ::, 0.4::artist:wanke ::, year 2024, year 2025, incredibly absurdres, hyper detail, very aesthetic, highres, masterpiece, best quality, amazing quality, best illustration, novel illustration",
      negativePrompt: "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, watermark, reference, username, signature, artist:xinzoruo, artist:milkpanda, artist collaboration, variant set, large variant set, toon (style), oekaki, chibi, turnaround, monochrome, screentones, dated, old, 1990s (style), distorted composition, bad perspective, animation error, disorganized colors, vertical lines, vertical banding, blurry, upscaled, fewer details, unfinished, incomplete, amateur, cheesy, unsatisfactory, inadequate, deficient, subpar, poor, displeasing, bad illustration, bad portrait",
      description: "NovelAI V5 테스트와 검증을 위한 기본 그림체 프롬프트입니다."
    },
    {
      id: "comic_page_illustration_style",
      title: "만화 추천 그림체",
      prompt: "0.6::rusellunt ::, 0.3::mikozin ::, 0.6::wagashi (dagashiya) ::, 0.7::michiking, ::, 0.9::manglife ::, 0.6::typehatena ::, 1.3::healthyman ::, 0.4::artist:qiandaiyiyu ::, year 2026, year 2025, masterpiece, best quality, very aesthetic, best illustration, newest, highres, incredibly absurdres, hyper detail",
      negativePrompt: "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, 3::signature, artist name ::, negative space, blank page, mismatched pupils, bad anatomy, bad face, ugly, bad eyes, 2::smudged eyes, poorly drawn eyes, messy eye details ::, 3::simple eyes, blurry eyes ::, bad hands, extra digits, missing fingers, 2::fused fingers, fused arms, merged arms, fused limbs, merged limbs ::, missing arms, extra arms, extra legs, bad feet, 2::artist collaboration ::, artist:bkub, artist:xinzoruo, artist:milkpanda, artist:kurukurumagical, 0.5::artist:ratatatat74 ::, chibi, toon (style), 1980s (style), 1990s (style), one-hour drawing challenge, 1.5::3d ::, flat color, pale color, character doll, character plush, character plush doll, too many accessories, censored, official style, official art",
      description: "카툰·만화 페이지 연출에 적합한 기본 그림체 프롬프트입니다."
    }
  ],
  DEFAULT_MALE_PERSONA_PROMPT: "kazehaya shouta",
  DEFAULT_OUTFIT_PART_FRAMING_WEIGHTS: {
    head: {
      portrait: 1,
      "upper body": 1,
      "cowboy shot": 1,
      "lower body": 0,
      "feet out of frame": 1,
      "full body": 1
    },
    top: {
      portrait: 1,
      "upper body": 1,
      "cowboy shot": 1,
      "lower body": 0,
      "feet out of frame": 1,
      "full body": 1
    },
    bottom: {
      portrait: 0,
      "upper body": 0.5,
      "cowboy shot": 1,
      "lower body": 1,
      "feet out of frame": 1,
      "full body": 1
    },
    legs: {
      portrait: 0,
      "upper body": 0,
      "cowboy shot": 0.8,
      "lower body": 1,
      "feet out of frame": 1,
      "full body": 1
    },
    feet: {
      portrait: 0,
      "upper body": 0,
      "cowboy shot": 0,
      "lower body": 1,
      "feet out of frame": 0,
      "full body": 1
    }
  },
  DEFAULT_OUTFIT_PART_CONTEXT_WEIGHT_RULES: [
    {
      id: "insertion_bottom_low",
      match: {
        pathIncludes: [
          "insertion"
        ]
      },
      weights: {
        bottom: 1
      }
    }
  ],
  ANIMA_DEFAULT_POSITIVE_PROMPT: "masterpiece, best quality, score_7, safe",
  ANIMA_DEFAULT_NEGATIVE_PROMPT: "worst quality, low quality, score_1, score_2, score_3, artist name, blurry, jpeg artifacts, chromatic aberration"
};
// src/shared/contract/data/filename-tag-table.json
var filename_tag_table_default = {
  source: "AssetMaid.pretty.js lines 88607-89537 (znt) and 89538-89705 (Sfe)",
  rawRows: [["2boys", "scene", "exclude"], ["2girls", "scene", "exclude"], ["3boys", "scene", "exclude"], ["3d", "composition", "keep"], ["3girls", "scene", "exclude"], ["4boys", "scene", "exclude"], ["4girls", "scene", "exclude"], ["69", "scene", "exclude"], ["a-pose", "pose", "prefer"], ["abstract", "composition", "keep"], ["abstract_background", "composition", "keep"], ["affectionate", "emotion", "keep"], ["afterimage", "composition", "keep"], ["ahegao", "emotion", "keep", "아헤가오"], ["akanbe", "emotion", "keep"], ["all_fours", "pose", "caution"], ["amazon_position", "scene", "exclude"], ["american_flag_bikini", "outfit", "keep"], ["amesuku_gyaru", "outfit", "keep"], ["amused", "emotion", "keep"], ["anal", "scene", "exclude"], ["anal_beads", "scene", "exclude"], ["anal_fingering", "scene", "exclude"], ["anal_object_insertion", "scene", "exclude"], ["anal_tail", "scene", "exclude"], ["angry", "emotion", "keep", "anger", "분노", "화남", "怒り", "愤怒"], ["anilingus", "scene", "exclude"], ["animal_focus", "composition", "keep"], ["annoyed", "emotion", "keep"], ["aqua_dress", "outfit", "keep"], ["aqua_eyes", "context", "keep"], ["aqua_hair", "context", "keep"], ["aqua_pants", "outfit", "keep"], ["aqua_skirt", "outfit", "keep"], ["arabian_clothes", "outfit", "keep"], ["aran_sweater", "outfit", "keep"], ["arched_back", "pose", "caution"], ["argyle_background", "composition", "keep"], ["aristocratic_clothes", "outfit", "keep"], ["arm_behind_back", "pose", "caution"], ["arm_behind_head", "pose", "caution"], ["arm_between_breasts", "pose", "caution"], ["arm_support", "pose", "caution"], ["armor", "outfit", "keep", "armour", "갑옷"], ["armored_dress", "outfit", "keep"], ["armpit_focus", "composition", "caution"], ["armpit_sex", "scene", "exclude"], ["arms_behind_back", "pose", "caution"], ["arms_under_breasts", "pose", "caution"], ["aroused", "emotion", "keep"], ["artificial_vagina", "scene", "exclude"], ["asa_no_ha_(pattern)", "composition", "keep"], ["ass_focus", "composition", "caution"], ["asset", "context", "keep"], ["astonished", "emotion", "keep"], ["asymmetrical_pants", "outfit", "keep"], ["awestruck", "emotion", "keep"], ["awkward", "emotion", "keep"], ["back_focus", "composition", "caution"], ["back_view", "pose", "caution"], ["background", "scene", "exclude"], ["backgroundless", "composition", "keep"], ["backless_dress", "outfit", "keep"], ["backless_leotard", "outfit", "keep"], ["backless_outfit", "outfit", "keep"], ["backless_swimsuit", "outfit", "keep"], ["backlighting", "composition", "keep"], ["bad_anatomy", "composition", "keep"], ["ball_gag", "scene", "exclude"], ["banner", "scene", "exclude"], ["base", "marker", "keep"], ["baseball_uniform", "outfit", "keep"], ["bashful", "emotion", "keep"], ["basic", "marker", "keep"], ["basketball_uniform", "outfit", "keep"], ["bdsm", "scene", "exclude"], ["bent_over", "pose", "caution"], ["bestiality", "scene", "exclude"], ["between_legs", "pose", "caution"], ["bike_shorts", "outfit", "keep"], ["bikini", "outfit", "keep", "비키니"], ["bikini_armor", "outfit", "keep"], ["biting_own_lip", "emotion", "keep"], ["black_background", "composition", "keep"], ["black_dress", "outfit", "keep"], ["black_eyes", "context", "keep"], ["black_hair", "context", "keep"], ["black_hanfu", "outfit", "keep"], ["black_serafuku", "outfit", "keep"], ["black_skirt", "outfit", "keep"], ["black_tears", "emotion", "keep"], ["blackout", "scene", "exclude"], ["blank_stare", "emotion", "keep"], ["blonde_hair", "context", "keep"], ["blouse", "outfit", "keep"], ["blue_dress", "outfit", "keep"], ["blue_eyes", "context", "keep"], ["blue_hair", "context", "keep"], ["blue_skirt", "outfit", "keep"], ["blush", "emotion", "keep", "blushing", "홍조"], ["blush_stickers", "emotion", "keep"], ["body_blush", "emotion", "keep"], ["bokeh", "composition", "keep"], ["bondage", "scene", "exclude"], ["border", "composition", "keep"], ["borderless_panels", "composition", "keep"], ["bored", "emotion", "keep"], ["bottomless", "clothing-state", "exclude"], ["bound_ankles", "scene", "exclude"], ["bound_arms", "scene", "exclude"], ["bound_legs", "scene", "exclude"], ["bound_thighs", "scene", "exclude"], ["bound_together", "scene", "exclude"], ["bound_torso", "scene", "exclude"], ["bound_wrists", "scene", "exclude"], ["bowlegged_pose", "pose", "caution"], ["bra", "outfit", "keep"], ["breast_sucking", "scene", "exclude"], ["bridal", "outfit", "keep"], ["brown_dress", "outfit", "keep"], ["brown_eyes", "context", "keep"], ["brown_hair", "context", "keep"], ["brown_skirt", "outfit", "keep"], ["bubble_skirt", "outfit", "keep"], ["bukkake", "scene", "exclude"], ["business", "outfit", "keep"], ["butt_plug", "scene", "exclude"], ["butterfly_sitting", "pose", "caution"], ["buttjob", "scene", "exclude"], ["calm", "emotion", "keep"], ["cape", "outfit", "keep"], ["capri_pants", "outfit", "keep"], ["cardigan", "outfit", "keep"], ["caressing_testicles", "scene", "exclude"], ["casual", "outfit", "keep", "캐주얼"], ["casualwear", "outfit", "keep"], ["caustics", "composition", "keep"], ["censored", "context", "caution"], ["char", "context", "keep"], ["character", "context", "keep"], ["chart", "composition", "keep"], ["checkered_background", "composition", "keep"], ["child_carry", "pose", "caution"], ["chinese_clothes", "outfit", "keep"], ["circle_formation", "pose", "caution"], ["classic_lolita", "outfit", "keep"], ["claw_pose", "pose", "caution"], ["clenched_hand", "pose", "caution"], ["clenched_hands", "pose", "caution"], ["clenched_teeth", "emotion", "keep"], ["clitoral_stimulation", "scene", "exclude"], ["close-up", "composition", "caution", "closeup"], ["closed_eyes", "emotion", "keep"], ["closed_mouth", "emotion", "keep"], ["clothed_sex", "scene", "exclude"], ["clothes", "outfit", "keep"], ["clothes_lift", "clothing-state", "caution"], ["clothing", "outfit", "keep"], ["clothing_aside", "clothing-state", "caution"], ["clueless", "emotion", "keep"], ["coat", "outfit", "keep"], ["cocked_eyebrow", "emotion", "keep"], ["cocktail_dress", "outfit", "keep"], ["collage", "composition", "keep"], ["collared_jacket", "outfit", "keep"], ["column_lineup", "composition", "keep"], ["comic", "composition", "keep"], ["completely_nude", "clothing-state", "exclude"], ["compression_shirt", "outfit", "keep"], ["concentrating", "emotion", "keep"], ["confident", "emotion", "keep"], ["confused", "emotion", "keep"], ["content", "emotion", "keep"], ["contented", "emotion", "keep"], ["contrapposto", "pose", "caution"], ["copy", "context", "keep"], ["corset", "outfit", "keep"], ["costume", "outfit", "keep"], ["covering_face", "pose", "caution"], ["covering_own_mouth", "pose", "caution"], ["cowboy_shot", "composition", "keep"], ["cowgirl", "pose", "caution"], ["cowgirl_position", "scene", "exclude", "기승위", "騎乗位", "骑乘位"], ["crazy_grin", "emotion", "keep"], ["crazy_smile", "emotion", "keep"], ["creampie", "scene", "exclude"], ["cropped_arms", "composition", "caution"], ["cropped_head", "composition", "caution"], ["cropped_jacket", "outfit", "keep"], ["cropped_legs", "composition", "caution"], ["cropped_shoulders", "composition", "caution"], ["cropped_torso", "composition", "caution"], ["cross-laced_dress", "outfit", "keep"], ["cross-laced_skirt", "outfit", "keep"], ["crossed_ankles", "pose", "caution"], ["crossed_arms", "pose", "caution"], ["crossed_legs", "pose", "caution"], ["crotch_rope", "scene", "exclude"], ["crotch_rub", "scene", "exclude"], ["crouching", "pose", "caution"], ["crying", "emotion", "keep", "cry", "울음", "우는", "泣く", "哭泣"], ["crying_with_eyes_open", "emotion", "keep"], ["cum_in_pussy", "scene", "exclude"], ["cumshot", "scene", "exclude"], ["cunnilingus", "scene", "exclude", "커닐링구스"], ["curious", "emotion", "keep"], ["curled_fingers", "pose", "caution"], ["curled_up", "pose", "caution"], ["curtsey", "pose", "caution"], ["cyber_fashion", "outfit", "keep"], ["dailywear", "outfit", "keep"], ["dancing", "pose", "caution"], ["dazed", "emotion", "keep"], ["decora", "outfit", "keep"], ["deepthroat", "scene", "exclude"], ["default", "marker", "keep"], ["denim_shorts", "outfit", "keep"], ["depressed", "emotion", "keep"], ["depth_of_field", "composition", "keep"], ["despair", "emotion", "keep"], ["determined", "emotion", "keep"], ["diagonal-striped_background", "composition", "keep"], ["different_reflection", "composition", "keep"], ["diffraction_spikes", "composition", "keep"], ["dildo", "scene", "exclude"], ["disappointed", "emotion", "keep"], ["disdain", "emotion", "keep"], ["disgust", "emotion", "keep", "disgusted", "혐오"], ["dogeza", "pose", "caution", "도게자", "土下座"], ["doggystyle", "scene", "exclude", "doggy_style", "후배위", "後背位"], ["dolphin_shorts", "outfit", "keep"], ["double_fox_shadow_puppet", "pose", "caution"], ["double_handjob", "scene", "exclude"], ["double_v", "pose", "caution"], ["doyagao", "emotion", "keep"], ["dress", "outfit", "keep", "드레스"], ["dress_lift", "clothing-state", "caution"], ["dress_pull", "clothing-state", "caution"], ["dress_shirt", "outfit", "keep"], ["drooling", "emotion", "keep"], ["drop_shadow", "composition", "keep"], ["dutch_angle", "composition", "keep"], ["ear_blush", "emotion", "keep"], ["edit", "context", "keep"], ["edited", "context", "keep"], ["egasumi", "composition", "keep"], ["elated", "emotion", "keep"], ["embarrassed", "emotion", "keep", "부끄러움", "당황"], ["embarrassment", "emotion", "keep"], ["emo_fashion", "outfit", "keep"], ["emoticon", "emotion", "keep"], ["emotion", "context", "keep"], ["ero", "context", "caution"], ["evening_gown", "outfit", "keep"], ["everyday", "outfit", "keep"], ["everyone", "composition", "keep"], ["evil_grin", "emotion", "keep"], ["evil_smile", "emotion", "keep"], ["excited", "emotion", "keep"], ["exhausted", "emotion", "keep"], ["expression", "context", "keep"], ["expressionless", "emotion", "keep", "무표정"], ["eyelid_pull", "emotion", "keep"], ["eyes_out_of_frame", "composition", "caution"], ["face-to-face", "pose", "caution"], ["facing_down", "pose", "caution"], ["facing_up", "pose", "caution"], ["fake_magazine_cover", "composition", "keep"], ["fake_screenshot", "composition", "keep"], ["false_smile", "emotion", "keep"], ["fanning_self", "pose", "caution"], ["fashion", "outfit", "keep"], ["faux_figurine", "composition", "keep"], ["faux_traditional_media", "composition", "keep"], ["feet_out_of_frame", "composition", "caution"], ["fellatio", "scene", "exclude", "blowjob", "펠라치오"], ["fellatio_gesture", "pose", "caution"], ["femdom", "scene", "exclude"], ["fetal_position", "pose", "caution"], ["fighting_stance", "pose", "caution"], ["figure_four_sitting", "pose", "caution"], ["final", "context", "keep"], ["finger_counting", "pose", "caution"], ["finger_heart", "pose", "caution"], ["finger_to_mouth", "pose", "caution"], ["finger_to_own_chin", "pose", "caution"], ["fingering", "scene", "exclude"], ["fingering_through_clothes", "scene", "exclude"], ["fingering_through_panties", "scene", "exclude"], ["fisheye", "composition", "keep"], ["flak_jacket", "outfit", "keep"], ["flat_color", "composition", "keep"], ["flexible", "pose", "caution"], ["flustered", "emotion", "keep"], ["folded", "pose", "caution"], ["foot_out_of_frame", "composition", "caution"], ["footjob", "scene", "exclude"], ["footjob_with_legwear", "scene", "exclude"], ["forced_smile", "emotion", "keep"], ["forehead-to-forehead", "pose", "caution"], ["foreshortening", "composition", "keep"], ["formal", "outfit", "keep"], ["formal_clothes", "outfit", "keep"], ["foursome", "scene", "exclude"], ["fox_shadow_puppet", "pose", "caution"], ["frogtie", "scene", "exclude"], ["from_above", "composition", "keep"], ["from_behind", "composition", "caution"], ["from_below", "composition", "keep"], ["frottage", "scene", "exclude"], ["frown", "emotion", "keep", "frowning"], ["frustrated", "emotion", "keep"], ["fucked_silly", "emotion", "keep"], ["full-face_blush", "emotion", "keep"], ["full_body", "composition", "prefer", "fullbody", "전신"], ["full_nelson", "pose", "caution"], ["furious", "emotion", "keep"], ["furrowed_brow", "emotion", "keep"], ["gag", "scene", "exclude"], ["gag_harness", "scene", "exclude"], ["gakuran", "outfit", "keep"], ["game_screenshot_background", "composition", "keep"], ["game_screenshot_inset", "composition", "keep"], ["gangbang", "scene", "exclude"], ["ganguro", "outfit", "keep"], ["gesugao", "emotion", "keep"], ["ghost_pose", "pose", "caution"], ["giggling", "emotion", "keep"], ["gingham_clothes", "outfit", "keep"], ["girl_on_top", "pose", "caution"], ["glaring", "emotion", "keep"], ["gloom_(expression)", "emotion", "keep"], ["goth_fashion", "outfit", "keep"], ["gothic", "outfit", "keep"], ["gothic_lolita", "outfit", "keep"], ["gothic_punk", "outfit", "keep"], ["gown", "outfit", "keep"], ["grabbing_another's_breast", "scene", "exclude"], ["grabbing_own_breast", "scene", "exclude"], ["gradient_kimono", "outfit", "keep"], ["green_dress", "outfit", "keep"], ["green_eyes", "context", "keep"], ["green_hair", "context", "keep"], ["green_skirt", "outfit", "keep"], ["grey_dress", "outfit", "keep"], ["grey_eyes", "context", "keep"], ["grey_hair", "context", "keep"], ["grey_skirt", "outfit", "keep"], ["grid_background", "composition", "keep"], ["grimace", "emotion", "keep"], ["grin", "emotion", "keep", "grinning"], ["groping", "scene", "exclude"], ["group_picture", "scene", "exclude"], ["group_sex", "scene", "exclude"], ["grumpy", "emotion", "keep"], ["guided_breast_grab", "scene", "exclude"], ["guilty", "emotion", "keep"], ["gyaru", "outfit", "keep"], ["gyaruo", "outfit", "keep"], ["gym", "outfit", "keep"], ["gym_shorts", "outfit", "keep"], ["gym_uniform", "outfit", "keep"], ["hairjob", "scene", "exclude"], ["halftone", "composition", "keep"], ["halter_dress", "outfit", "keep"], ["hanbok", "outfit", "keep", "한복"], ["hand_behind_head", "pose", "caution"], ["hand_in_pocket", "pose", "caution"], ["hand_on_another's_chest", "pose", "caution"], ["hand_on_another's_shoulder", "pose", "caution"], ["hand_on_own_ass", "pose", "caution"], ["hand_on_own_chest", "pose", "caution"], ["hand_on_own_hip", "pose", "caution"], ["hand_on_own_neck", "pose", "caution"], ["hand_on_own_stomach", "pose", "caution"], ["hand_on_own_thigh", "pose", "caution"], ["hand_to_own_mouth", "pose", "caution"], ["handjob", "scene", "exclude"], ["hands_in_pocket", "pose", "caution"], ["hands_in_pockets", "pose", "caution"], ["hands_on_another's_shoulders", "pose", "caution"], ["hands_on_lap", "pose", "caution"], ["hands_on_own_hips", "pose", "caution"], ["hands_on_own_legs", "pose", "caution"], ["hands_on_own_thighs", "pose", "caution"], ["hands_up", "pose", "caution"], ["handsfree_paizuri", "scene", "exclude"], ["handstand", "pose", "caution"], ["happy", "emotion", "keep", "happiness", "기쁨", "행복", "快乐"], ["happy_sex", "scene", "exclude"], ["happy_tears", "emotion", "keep"], ["harem_outfit", "outfit", "keep"], ["head_back", "pose", "caution"], ["head_down", "pose", "caution"], ["head_on_head", "pose", "caution"], ["head_only", "composition", "caution"], ["head_out_of_frame", "composition", "caution"], ["heads_together", "pose", "caution"], ["heart-shaped_boob_challenge", "pose", "caution"], ["heart_hands", "pose", "caution"], ["heart_hands_failure", "pose", "caution"], ["heart_tail", "pose", "caution"], ["heisei_retro", "outfit", "keep"], ["hentai", "context", "caution"], ["hiding", "pose", "caution"], ["high_contrast", "composition", "keep"], ["hogtie", "scene", "exclude"], ["holding_another's_leg", "pose", "caution"], ["holding_another's_legs", "pose", "caution"], ["holding_own_leg", "pose", "caution"], ["holding_own_legs_back", "pose", "caution"], ["hooded_cloak", "outfit", "keep"], ["hooded_dress", "outfit", "keep"], ["hooded_jacket", "outfit", "keep"], ["hooded_sweater", "outfit", "keep"], ["hooded_track_jacket", "outfit", "keep"], ["hoodie", "outfit", "keep"], ["hopeful", "emotion", "keep"], ["horizon", "composition", "keep"], ["horrified", "emotion", "keep"], ["houndstooth", "composition", "keep"], ["hugging_own_legs", "pose", "caution"], ["icon", "scene", "exclude"], ["idle", "pose", "prefer"], ["image", "context", "keep"], ["img", "context", "keep"], ["implied_fellatio", "scene", "exclude"], ["implied_masturbation", "scene", "exclude"], ["impossible_shirt", "outfit", "keep"], ["index_finger_raised", "pose", "caution"], ["index_fingers_together", "pose", "caution"], ["indian_style", "pose", "caution"], ["indifferent", "emotion", "keep"], ["inset_border", "composition", "keep"], ["intercourse", "scene", "exclude"], ["invisible_chair", "pose", "caution"], ["isometric", "composition", "keep"], ["jacket", "outfit", "keep"], ["japanese_clothes", "outfit", "keep"], ["jealous", "emotion", "keep"], ["jeans", "outfit", "keep"], ["jersey_maid", "outfit", "keep"], ["jirai_kei", "outfit", "keep"], ["jojo_pose", "pose", "caution"], ["joyful", "emotion", "keep"], ["jumping", "pose", "caution"], ["kikkoumon", "composition", "keep"], ["kikumon", "composition", "keep"], ["kimono", "outfit", "keep", "기모노"], ["kimono_skirt", "outfit", "keep"], ["kindergarten_uniform", "outfit", "keep"], ["knee_up", "pose", "caution"], ["kneeling", "pose", "caution", "kneel"], ["knees", "pose", "caution"], ["knees_out_of_frame", "composition", "caution"], ["knees_together_feet_apart", "pose", "caution"], ["kogal", "outfit", "keep"], ["korean_clothes", "outfit", "keep"], ["kuji-in", "pose", "caution"], ["lace-trimmed_dress", "outfit", "keep"], ["lace-trimmed_skirt", "outfit", "keep"], ["lace_panties", "outfit", "keep"], ["large_insertion", "scene", "exclude"], ["latex", "outfit", "keep"], ["laughing", "emotion", "keep", "laugh", "laughter", "웃음"], ["layered_clothes", "outfit", "keep"], ["layered_kimono", "outfit", "keep"], ["leash", "scene", "exclude"], ["leather", "outfit", "keep"], ["leg_lift", "pose", "caution"], ["leg_lock", "pose", "caution"], ["legs", "pose", "caution"], ["legs_folded", "pose", "caution"], ["legs_over_head", "pose", "caution"], ["legs_together", "pose", "caution"], ["legs_up", "pose", "caution"], ["lens_flare", "composition", "keep"], ["letterboxed", "composition", "keep"], ["lewd", "context", "caution"], ["licking", "emotion", "keep"], ["licking_foot", "scene", "exclude"], ["licking_testicle", "scene", "exclude"], ["lifting_another's_clothes", "clothing-state", "caution"], ["lifting_own_clothes", "clothing-state", "caution"], ["light_blush", "emotion", "keep"], ["light_frown", "emotion", "keep"], ["light_smile", "emotion", "keep"], ["lineart", "scene", "exclude"], ["lineup", "composition", "keep"], ["load_bearing_vest", "outfit", "keep"], ["logo", "scene", "exclude"], ["lolita", "outfit", "keep"], ["lolita_fashion", "outfit", "keep"], ["lonely", "emotion", "keep"], ["long_dress", "outfit", "keep"], ["long_skirt", "outfit", "keep"], ["looking_back", "pose", "caution"], ["looking_through_own_legs", "pose", "caution"], ["lovestruck", "emotion", "keep"], ["lower_body", "composition", "caution"], ["lowered_eyelids", "emotion", "keep"], ["lowleg_pants", "outfit", "keep"], ["lowleg_skirt", "outfit", "keep"], ["lying", "pose", "caution"], ["maid", "outfit", "keep", "메이드", "メイド"], ["maid_apron", "outfit", "keep"], ["male_maid", "outfit", "keep"], ["male_masturbation", "scene", "exclude"], ["map", "scene", "exclude"], ["masturbating", "scene", "exclude"], ["masturbation", "scene", "exclude"], ["masturbation_through_clothes", "scene", "exclude"], ["masturbation_under_clothes", "scene", "exclude"], ["mating_press", "scene", "exclude"], ["medium_dress", "outfit", "keep"], ["meiji_schoolgirl_uniform", "outfit", "keep"], ["micro_bikini", "outfit", "keep"], ["micro_bra", "outfit", "keep"], ["micro_panties", "outfit", "keep"], ["micro_shorts", "outfit", "keep"], ["microdress", "outfit", "keep"], ["middle_finger", "pose", "caution"], ["military", "outfit", "keep"], ["military_dress_uniform", "outfit", "keep"], ["military_jacket", "outfit", "keep"], ["military_uniform", "outfit", "keep"], ["mismatched_bikini", "outfit", "keep"], ["mismatched_eyebrows", "emotion", "keep"], ["missionary", "scene", "exclude", "정상위"], ["mob_face", "emotion", "keep"], ["monochrome", "composition", "keep"], ["mosaic", "context", "caution"], ["mouth_insertion", "scene", "exclude"], ["multiple_boys", "scene", "exclude"], ["multiple_expressions", "emotion", "keep"], ["multiple_girls", "scene", "exclude"], ["multiple_monochrome", "composition", "keep"], ["mutual_masturbation", "scene", "exclude"], ["naked", "clothing-state", "exclude"], ["naked_dogeza", "clothing-state", "exclude"], ["nature", "composition", "keep"], ["naughty_face", "emotion", "keep"], ["naval_uniform", "outfit", "keep"], ["negative_space", "composition", "keep"], ["nervous", "emotion", "keep"], ["nervous_smile", "emotion", "keep"], ["nervous_sweating", "emotion", "keep"], ["neutral", "emotion", "keep"], ["nightgown", "outfit", "keep"], ["nipple_tweak", "scene", "exclude"], ["no_background", "composition", "keep"], ["no_lineart", "composition", "keep"], ["no_mouth", "emotion", "keep"], ["normal", "marker", "keep"], ["nose_blush", "emotion", "keep"], ["nose_bubble", "emotion", "keep"], ["noses_touching", "pose", "caution"], ["nsfw", "context", "caution"], ["nude", "clothing-state", "exclude"], ["nun", "outfit", "keep"], ["nurse", "outfit", "keep"], ["nursing_handjob", "scene", "exclude"], ["o3o", "emotion", "keep"], ["object_focus", "composition", "caution"], ["object_insertion", "scene", "exclude"], ["off-shoulder_sweater", "outfit", "keep"], ["office", "outfit", "keep"], ["ojou-sama_pose", "pose", "caution"], ["ok_sign", "pose", "caution"], ["on_back", "pose", "caution"], ["on_one_knee", "pose", "caution"], ["on_side", "pose", "caution"], ["on_stomach", "pose", "caution"], ["one_eye_closed", "emotion", "keep"], ["open_clothes", "clothing-state", "caution"], ["open_hand", "pose", "caution"], ["open_hands", "pose", "caution"], ["open_mouth", "emotion", "keep"], ["open_pants", "outfit", "keep"], ["open_shirt", "clothing-state", "caution"], ["open_shorts", "outfit", "keep"], ["oral", "context", "caution"], ["orange_dress", "outfit", "keep"], ["orange_eyes", "context", "keep"], ["orange_hair", "context", "keep"], ["orange_skirt", "outfit", "keep"], ["orgy", "scene", "exclude"], ["ornate_border", "composition", "keep"], ["other_focus", "composition", "keep"], ["ouji_fashion", "outfit", "keep"], ["out-of-frame_censoring", "composition", "keep"], ["out_of_frame", "composition", "caution"], ["outfit", "outfit", "keep"], ["outside_border", "composition", "keep"], ["overalls", "outfit", "keep"], ["oversized_shirt", "outfit", "keep"], ["paizuri", "scene", "exclude"], ["paizuri_under_clothes", "scene", "exclude"], ["pajamas", "outfit", "keep", "pyjamas", "잠옷"], ["palms_together", "pose", "caution"], ["panic", "emotion", "keep"], ["panicking", "emotion", "keep"], ["pant_suit", "outfit", "keep"], ["pants", "outfit", "keep", "바지"], ["pantyshot", "composition", "caution"], ["paper_texture", "composition", "keep"], ["parted_lips", "emotion", "keep"], ["partially_removed_clothes", "clothing-state", "caution"], ["partially_underwater_shot", "composition", "keep"], ["paw_pose", "pose", "caution"], ["peeing", "context", "caution"], ["penetration", "scene", "exclude"], ["perspective", "composition", "keep"], ["pet_play", "context", "caution"], ["pigeon-toed", "pose", "caution"], ["piledriver_(sex)", "scene", "exclude"], ["piledriver_sex", "scene", "exclude"], ["pillarboxed", "composition", "keep"], ["pinafore_dress", "outfit", "keep"], ["pink_dress", "outfit", "keep"], ["pink_eyes", "context", "keep"], ["pink_hair", "context", "keep"], ["pink_skirt", "outfit", "keep"], ["pinky_out", "pose", "caution"], ["pinstripe_dress", "outfit", "keep"], ["pinstripe_vest", "outfit", "keep"], ["pixelated", "composition", "keep"], ["plaid_background", "composition", "keep"], ["pleading_eyes", "emotion", "keep"], ["pleated_dress", "outfit", "keep"], ["pleated_shorts", "outfit", "keep"], ["pleated_skirt", "outfit", "keep"], ["pointing", "pose", "caution"], ["pointing_forward", "pose", "caution"], ["police", "outfit", "keep"], ["police_uniform", "outfit", "keep"], ["pornography", "scene", "exclude"], ["portrait", "composition", "caution"], ["posing", "pose", "caution"], ["pout", "emotion", "keep", "pouting"], ["pov", "composition", "caution"], ["pov_hands", "composition", "caution"], ["profile", "composition", "caution"], ["projected_inset", "composition", "keep"], ["prone_bone", "scene", "exclude"], ["prostration", "pose", "caution"], ["proud", "emotion", "keep"], ["puffy_pants", "outfit", "keep"], ["punk", "outfit", "keep"], ["purple_dress", "outfit", "keep"], ["purple_eyes", "context", "keep"], ["purple_hair", "context", "keep"], ["purple_skirt", "outfit", "keep"], ["pursed_lips", "emotion", "keep"], ["pussyjob", "scene", "exclude"], ["r18", "context", "caution"], ["r18g", "context", "caution"], ["raised_eyebrow", "emotion", "keep"], ["raised_eyebrows", "emotion", "keep"], ["raised_inner_eyebrows", "emotion", "keep"], ["rape", "scene", "exclude"], ["reach-around", "scene", "exclude"], ["reclining", "pose", "caution"], ["red_border", "composition", "keep"], ["red_dress", "outfit", "keep"], ["red_eyes", "context", "keep"], ["red_hair", "context", "keep"], ["red_hanfu", "outfit", "keep"], ["red_skirt", "outfit", "keep"], ["reference_sheet", "composition", "keep"], ["relaxed", "emotion", "keep"], ["relaxing", "emotion", "keep"], ["relieved", "emotion", "keep"], ["retro_artstyle", "composition", "keep"], ["reverse_cowgirl", "scene", "exclude"], ["reverse_cowgirl_position", "scene", "exclude", "역기승위", "背面騎乗位"], ["reverse_suspended_congress", "scene", "exclude"], ["reverse_upright_straddle", "pose", "caution"], ["ribbed_sweater", "outfit", "keep"], ["riding_crop", "scene", "exclude"], ["robe", "outfit", "keep"], ["romper", "outfit", "keep"], ["rope", "scene", "exclude"], ["rotational_symmetry", "composition", "keep"], ["round_border", "composition", "keep"], ["rounded_corners", "composition", "keep"], ["running", "pose", "caution"], ["sad", "emotion", "keep", "sadness", "슬픔", "悲しい"], ["sad_smile", "emotion", "keep"], ["sakuramon", "composition", "keep"], ["salute", "pose", "caution"], ["santa", "outfit", "keep"], ["santa_costume", "outfit", "keep"], ["satisfied", "emotion", "keep"], ["sayagata", "composition", "keep"], ["scanlines", "composition", "keep"], ["scared", "emotion", "keep", "afraid", "fearful", "두려움"], ["scenery", "composition", "keep"], ["school", "outfit", "keep"], ["school_uniform", "outfit", "keep", "교복"], ["schoolwear", "outfit", "keep"], ["scowl", "emotion", "keep"], ["screaming", "emotion", "keep"], ["screenshot_inset", "composition", "keep"], ["seductive", "emotion", "keep"], ["seductive_smile", "emotion", "keep"], ["seigaiha", "composition", "keep"], ["seiza", "pose", "caution"], ["serafuku", "outfit", "keep"], ["serious", "emotion", "keep"], ["sex", "scene", "exclude"], ["sex_from_behind", "scene", "exclude"], ["sex_toy", "scene", "exclude"], ["sexually_suggestive", "scene", "exclude"], ["shaded_face", "emotion", "keep"], ["shared_clothes", "outfit", "keep"], ["shell_bikini", "outfit", "keep"], ["shippou_(pattern)", "composition", "keep"], ["shirt", "outfit", "keep", "셔츠"], ["shirt_lift", "clothing-state", "caution"], ["shirt_pull", "clothing-state", "caution"], ["shirt_under_shirt", "outfit", "keep"], ["short-sleeved_jacket", "outfit", "keep"], ["short-sleeved_sweater", "outfit", "keep"], ["short_dress", "outfit", "keep"], ["short_kimono", "outfit", "keep"], ["short_shorts", "outfit", "keep"], ["shorts", "outfit", "keep"], ["shorts_under_skirt", "outfit", "keep"], ["shushing", "pose", "caution"], ["shy", "emotion", "keep"], ["side_cape", "outfit", "keep"], ["side_view", "pose", "caution"], ["sideless_dress", "outfit", "keep"], ["sidelighting", "composition", "keep"], ["sideways", "composition", "keep"], ["sigh", "emotion", "keep"], ["silhouette", "scene", "exclude"], ["silver_dress", "outfit", "keep"], ["simple_background", "composition", "keep"], ["simulated_fellatio", "scene", "exclude"], ["single_tear", "emotion", "keep"], ["sitting", "pose", "caution", "sit", "앉기"], ["sketch", "scene", "exclude"], ["skirt", "outfit", "keep", "치마"], ["skirt_lift", "clothing-state", "caution"], ["skirt_pull", "clothing-state", "caution"], ["skirt_suit", "outfit", "keep"], ["sleeping", "pose", "caution"], ["sleepwear", "outfit", "keep"], ["sleepy", "emotion", "keep"], ["sleeveless_hoodie", "outfit", "keep"], ["sleeveless_shirt", "outfit", "keep"], ["smile", "emotion", "keep", "smiling", "미소", "스마일"], ["smirk", "emotion", "keep"], ["smug", "emotion", "keep"], ["sobbing", "emotion", "keep"], ["spitroast", "scene", "exclude"], ["split", "pose", "caution"], ["spooning", "pose", "caution"], ["sports_bikini", "outfit", "keep"], ["sportswear", "outfit", "keep"], ["spread_anus", "scene", "exclude"], ["spread_legs", "pose", "caution"], ["spread_pussy", "scene", "exclude"], ["spreader_bar", "scene", "exclude"], ["sprite", "context", "keep"], ["square_4koma", "composition", "keep"], ["squatting", "pose", "caution"], ["squatting_cowgirl_position", "scene", "exclude"], ["squinting", "emotion", "keep"], ["standing", "pose", "prefer", "stand", "서기"], ["standing_sex", "scene", "exclude"], ["standing_split", "pose", "caution"], ["static", "composition", "keep"], ["stats", "composition", "keep"], ["stealth_sex", "scene", "exclude"], ["steampunk", "outfit", "keep"], ["stifled_laugh", "emotion", "keep"], ["still_life", "composition", "keep"], ["straddling", "pose", "caution"], ["straddling_paizuri", "pose", "caution"], ["straight-on", "composition", "prefer", "front", "frontal", "front_view", "정면"], ["strap-on", "scene", "exclude"], ["strapless_bikini", "outfit", "keep"], ["strapless_bra", "outfit", "keep"], ["strapless_dress", "outfit", "keep"], ["strapless_shirt", "outfit", "keep"], ["streetwear", "outfit", "keep"], ["string_bikini", "outfit", "keep"], ["striped_background", "composition", "keep"], ["striped_hoodie", "outfit", "keep"], ["striped_pants", "outfit", "keep"], ["striped_shirt", "outfit", "keep"], ["suit", "outfit", "keep"], ["suit_jacket", "outfit", "keep"], ["sulking", "emotion", "keep"], ["summer_uniform", "outfit", "keep"], ["sunburst_background", "composition", "keep"], ["surprised", "emotion", "keep", "surprise", "놀람"], ["surreal", "composition", "keep"], ["suspended_congress", "scene", "exclude"], ["suspension", "scene", "exclude"], ["sway_back", "pose", "caution"], ["sweat", "emotion", "keep"], ["sweatdrop", "emotion", "keep"], ["sweater", "outfit", "keep"], ["sweater_dress", "outfit", "keep"], ["sweater_lift", "clothing-state", "caution"], ["sweater_vest", "outfit", "keep"], ["sweet_lolita", "outfit", "keep"], ["swimsuit", "outfit", "keep", "수영복"], ["symmetry", "composition", "keep"], ["t-shirt", "outfit", "keep"], ["table_humping", "scene", "exclude"], ["tachi-e", "composition", "keep"], ["tactical_clothes", "outfit", "keep"], ["taut_clothes", "outfit", "keep"], ["taut_shirt", "outfit", "keep"], ["tearing_up", "emotion", "keep"], ["tears", "emotion", "keep"], ["tears_from_one_eye", "emotion", "keep"], ["tenshi_kaiwai", "outfit", "keep"], ["testicle_sucking", "scene", "exclude"], ["thick_lips", "emotion", "keep"], ["thigh_sex", "scene", "exclude"], ["thinking", "emotion", "keep"], ["thoughtful", "emotion", "keep"], ["threesome", "scene", "exclude"], ["thumbs_down", "pose", "caution"], ["thumbs_up", "pose", "caution"], ["tired", "emotion", "keep"], ["top-down_bottom-up", "pose", "caution"], ["topless", "clothing-state", "exclude"], ["torn_clothes", "clothing-state", "caution"], ["torn_dress", "clothing-state", "caution"], ["torn_shirt", "clothing-state", "caution"], ["torogao", "emotion", "keep"], ["track_uniform", "outfit", "keep"], ["transparency", "composition", "keep"], ["transparent", "composition", "keep"], ["transparent_background", "composition", "keep"], ["trench_coat", "outfit", "keep"], ["triangle_mouth", "emotion", "keep"], ["tribadism", "scene", "exclude"], ["troll_face", "emotion", "keep"], ["turn_pale", "emotion", "keep"], ["turning_head", "pose", "caution"], ["turtleneck_dress", "outfit", "keep"], ["twisted_torso", "pose", "caution"], ["two-finger_salute", "pose", "caution"], ["two-footed_footjob", "scene", "exclude"], ["two-handed_handjob", "scene", "exclude"], ["two-tone_background", "composition", "keep"], ["u_u", "emotion", "keep"], ["unamused", "emotion", "keep"], ["unaware", "emotion", "keep"], ["unbuttoned_shirt", "clothing-state", "caution"], ["underlighting", "composition", "keep"], ["undressing", "clothing-state", "caution"], ["uneasy", "emotion", "keep"], ["unhappy", "emotion", "keep"], ["uniform", "outfit", "keep"], ["unmoving_pattern", "composition", "keep"], ["unsatisfied", "emotion", "keep"], ["untied_panties", "outfit", "keep"], ["upper_body", "composition", "caution", "upperbody", "상반신"], ["upright_straddle", "pose", "caution"], ["upside-down", "composition", "caution"], ["upturned_eyes", "emotion", "keep"], ["v-shaped_eyebrows", "emotion", "keep"], ["vaginal", "context", "caution"], ["vaginal_object_insertion", "scene", "exclude"], ["vanishing_point", "composition", "keep"], ["vertical-striped_background", "composition", "keep"], ["very_wide_shot", "composition", "caution"], ["vest", "outfit", "keep"], ["vibrator", "scene", "exclude"], ["victorian", "outfit", "keep"], ["viewfinder", "composition", "keep"], ["vignetting", "composition", "keep"], ["void_face", "emotion", "keep"], ["volleyball_uniform", "outfit", "keep"], ["wa_lolita", "outfit", "keep"], ["wa_maid", "outfit", "keep"], ["walking", "pose", "caution"], ["wariza", "pose", "caution"], ["watson_cross", "pose", "caution"], ["waving", "pose", "caution"], ["wavy_mouth", "emotion", "keep"], ["wedding", "outfit", "keep"], ["wedding_dress", "outfit", "keep"], ["whip", "scene", "exclude"], ["whispering", "pose", "caution"], ["white_background", "composition", "keep"], ["white_border", "composition", "keep"], ["white_bra", "outfit", "keep"], ["white_dress", "outfit", "keep"], ["white_eyes", "context", "keep"], ["white_hair", "context", "keep"], ["white_hanfu", "outfit", "keep"], ["white_romper", "outfit", "keep"], ["white_skirt", "outfit", "keep"], ["wide_eyed", "emotion", "keep"], ["wide_shot", "composition", "keep"], ["wide_spread_legs", "pose", "caution"], ["wince", "emotion", "keep"], ["wink", "emotion", "keep", "winking", "윙크"], ["winter_uniform", "outfit", "keep"], ["wip", "scene", "exclude"], ["witch", "outfit", "keep"], ["workwear", "outfit", "keep"], ["worried", "emotion", "keep"], ["xiangyun", "composition", "keep"], ["y2k_fashion", "outfit", "keep"], ["yagasuri", "composition", "keep"], ["yami_kawaii", "outfit", "keep"], ["yaoi", "context", "caution"], ["yawning", "emotion", "keep"], ["yellow_dress", "outfit", "keep"], ["yellow_eyes", "context", "keep"], ["yellow_skirt", "outfit", "keep"], ["yokozuwari", "pose", "caution"], ["yukata", "outfit", "keep"], ["yume_kawaii", "outfit", "keep"], ["yuri", "context", "caution"], ["zombie_pose", "pose", "caution"], ["zoom_layer", "composition", "keep"], ["기본", "marker", "keep"]],
  rankingVocab: { marker: [["default", "normal", "basic", "base", "기본"]], emotion: { fallbackTier: 5, tiers: [["expressionless"], ["neutral"], ["calm", "relaxed", "relaxing", "content", "contented", "light_smile", "light_frown"], ["smile", "serious", "indifferent", "thoughtful", "thinking", "concentrating", "confident", "determined"], ["affectionate", "amused", "angry", "annoyed", "aroused", "awkward", "bashful", "blank_stare", "bored", "clueless", "confused", "curious", "dazed", "depressed", "disappointed", "disdain", "disgust", "doyagao", "embarrassed", "embarrassment", "evil_smile", "false_smile", "flustered", "forced_smile", "frown", "frustrated", "glaring", "gloom_(expression)", "grumpy", "guilty", "happy", "hopeful", "jealous", "lonely", "lovestruck", "naughty_face", "nervous", "nervous_smile", "pout", "proud", "relieved", "sad", "sad_smile", "satisfied", "scared", "scowl", "seductive", "seductive_smile", "shy", "sigh", "sleepy", "smirk", "smug", "stifled_laugh", "sulking", "surprised", "tired", "unamused", "unaware", "uneasy", "unhappy", "unsatisfied", "worried"], ["akanbe", "astonished", "awestruck", "crying", "crying_with_eyes_open", "despair", "elated", "evil_grin", "excited", "exhausted", "furious", "giggling", "grimace", "grin", "happy_tears", "horrified", "joyful", "laughing", "panic", "panicking", "screaming", "sobbing", "wince", "yawning"], ["ahegao", "crazy_smile", "crazy_grin", "fucked_silly", "gesugao", "torogao", "troll_face"]], modifiers: ["biting_own_lip", "black_tears", "blush", "blush_stickers", "body_blush", "clenched_teeth", "closed_eyes", "closed_mouth", "cocked_eyebrow", "drooling", "ear_blush", "emoticon", "eyelid_pull", "full-face_blush", "furrowed_brow", "licking", "light_blush", "lowered_eyelids", "mismatched_eyebrows", "mob_face", "multiple_expressions", "nervous_sweating", "no_mouth", "nose_blush", "nose_bubble", "o3o", "one_eye_closed", "open_mouth", "parted_lips", "pleading_eyes", "pursed_lips", "raised_eyebrow", "raised_eyebrows", "raised_inner_eyebrows", "shaded_face", "single_tear", "squinting", "sweat", "sweatdrop", "tearing_up", "tears", "tears_from_one_eye", "thick_lips", "triangle_mouth", "turn_pale", "u_u", "upturned_eyes", "v-shaped_eyebrows", "void_face", "wavy_mouth", "wide_eyed", "wink"], limitedVisibility: ["closed_eyes", "one_eye_closed", "wink", "u_u", "shaded_face", "mob_face", "no_mouth", "void_face"] } }
};

// src/shared/contract/novelai-sampling.ts
var NOVELAI_SAMPLERS = [
  { value: "k_euler_ancestral", label: "Euler Ancestral" },
  { value: "k_euler", label: "Euler" },
  { value: "k_dpmpp_2m", label: "DPM++ 2M" },
  { value: "k_dpmpp_2m_sde", label: "DPM++ 2M SDE" },
  { value: "k_dpmpp_sde", label: "DPM++ SDE" },
  { value: "k_dpmpp_2s_ancestral", label: "DPM++ 2S Ancestral" },
  { value: "ddim_v3", label: "DDIM v3" }
];
var NOVELAI_NOISE_SCHEDULES = ["karras", "native", "exponential", "polyexponential"];
function novelAISamplingOptions(model) {
  const modern = /^nai-diffusion-(?:4|5)(?:-|$)/u.test(model);
  return {
    samplers: NOVELAI_SAMPLERS.filter((s) => modern ? s.value !== "ddim_v3" : s.value !== "k_dpmpp_2m_sde"),
    noiseSchedules: /^nai-diffusion-5(?:-|$)/u.test(model) ? ["karras"] : NOVELAI_NOISE_SCHEDULES
  };
}

// src/shared/contract/character.ts
var APPEARANCE_CATALOG = appearance_catalog_default;
var OTHER_ORDER_FIELDS = ["body.skin", "body.build", "body.proportions", "marks.distinctive", "nonhuman.features", "custom"];
var OTHER_ORDER_FIELD_SET = new Set(OTHER_ORDER_FIELDS);
var GROUP_TO_OUTFIT_PARTS = Object.freeze({
  "identity.character_tag": ["head", "top", "bottom"],
  "hair.color": ["head"],
  "hair.length": ["head"],
  "hair.style": ["head"],
  "head.other": ["head"],
  "eyes.color": ["head"],
  "eyes.structure": ["head"],
  "body.skin": ["top", "bottom"],
  "body.build": ["top", "bottom"],
  "body.proportions": ["top", "bottom", "legs"],
  "body.breast_size": ["top"],
  "body.breast_other": ["top"],
  "marks.distinctive": ["head", "top", "bottom"],
  "nonhuman.features": ["head", "top", "bottom"],
  custom: []
});
var catalogGroupsById = new Map(APPEARANCE_CATALOG.groups.map((g) => [g.id, g]));
var TRANSIENT_OUTFIT_KEYS = new Set(["decisionReason", "decisionConfidence", "createdAt", "updatedAt"]);
var TEXT_OUTFIT_KEYS = new Set(["description", "head", "top", "bottom", "legs", "feet"]);
var CUSTOM_CHARACTER_KEYS = new Set(["id", "title", "recognitionKeys", "appearanceDescription", "rosterRegistered", "workspaceEnabled", "analyzerEnabled", "origin"]);
var defaultPresets = default_presets_default;
var DEFAULT_ARTIST_PRESETS = defaultPresets.DEFAULT_ARTIST_PRESETS;
var DEFAULT_SELECTED_ARTIST_ID = "none";
var LEGACY_BUILTIN_ARTIST_PRESETS = defaultPresets.LEGACY_BUILTIN_ARTIST_PRESETS;
var LEGACY_BUILTIN_ARTIST_TEXT = Object.freeze({
  detail_anime_illustration_style: { title: "v5 verified style", description: "Default style prompt for testing and verifying NovelAI V5." },
  comic_page_illustration_style: { title: "Recommended comic style", description: "Default style prompt suited to cartoon and comic page staging." }
});
var LEGACY_DEFAULT_ARTIST_ID = "detail_anime_illustration_style";
var ARTISTS_GLOBAL_VERSION = 2;
var DEFAULT_MALE_PERSONA_PROMPT = defaultPresets.DEFAULT_MALE_PERSONA_PROMPT;
var DEFAULT_OUTFIT_PART_FRAMING_WEIGHTS = defaultPresets.DEFAULT_OUTFIT_PART_FRAMING_WEIGHTS;
var DEFAULT_OUTFIT_PART_CONTEXT_WEIGHT_RULES = defaultPresets.DEFAULT_OUTFIT_PART_CONTEXT_WEIGHT_RULES;
var ANIMA_DEFAULT_POSITIVE_PROMPT = defaultPresets.ANIMA_DEFAULT_POSITIVE_PROMPT;
var ANIMA_DEFAULT_NEGATIVE_PROMPT = defaultPresets.ANIMA_DEFAULT_NEGATIVE_PROMPT;
var ARTIST_OVERRIDE_RANGES = Object.freeze({ steps: { min: 1, max: 50, step: 1 }, scale: { min: 0, max: 20, step: 0.1 }, cfgRescale: { min: 0, max: 1, step: 0.01 } });
function migrateLegacyBuiltinArtists(raw, referencedIds = []) {
  const cp = asRecord(asRecord(raw).characterPrompt);
  const entries = asArray(cp.artistPrompts).filter(isPlainObject).map((e) => jsonClone(e));
  const defaultArtistId = trimString(cp.defaultArtistId) || LEGACY_DEFAULT_ARTIST_ID;
  const legacy = new Map(LEGACY_BUILTIN_ARTIST_PRESETS.map((p) => [p.id, p]));
  const out = entries.map((entry) => {
    const preset = legacy.get(trimString(entry.id));
    if (!preset)
      return entry;
    const prompt = trimString(entry.prompt) ? entry.prompt : preset.prompt;
    const negativePrompt = trimString(entry.negativePrompt) ? entry.negativePrompt : preset.negativePrompt;
    const text = LEGACY_BUILTIN_ARTIST_TEXT[preset.id];
    const storedTitle = trimString(entry.title);
    const title = storedTitle && storedTitle !== preset.id && storedTitle !== preset.title ? storedTitle : text?.title ?? preset.title;
    return { ...entry, id: preset.id, title, prompt, negativePrompt, ...entry.description === undefined ? { description: text?.description ?? preset.description } : {} };
  });
  const present = new Set(out.map((e) => trimString(e.id)));
  for (const id of [defaultArtistId, ...referencedIds]) {
    const preset = legacy.get(trimString(id));
    if (!preset || present.has(preset.id))
      continue;
    const text = LEGACY_BUILTIN_ARTIST_TEXT[preset.id];
    out.push({ id: preset.id, title: text?.title ?? preset.title, prompt: preset.prompt, negativePrompt: preset.negativePrompt, description: text?.description ?? preset.description });
    present.add(preset.id);
  }
  return { characterPrompt: { artistPrompts: out, defaultArtistId }, version: ARTISTS_GLOBAL_VERSION };
}
var NO_ARTIST_ID = "none";
function createDefaultAnimaArtists() {
  return { version: 1, entries: [], selection: { defaultId: NO_ARTIST_ID, bySourceId: {} } };
}
function idText(value) {
  return typeof value === "string" || typeof value === "number" ? String(value).trim() : "";
}
function normalizeAnimaArtists(value) {
  const r = asRecord(value);
  const selection = asRecord(r.selection);
  const entries = [];
  const ids = new Set;
  for (const raw of asArray(r.entries)) {
    const e = asRecord(raw);
    const id = idText(e.id);
    const title = idText(e.title ?? e.name ?? e.label) || id;
    const text = idText(e.text);
    if (!id || id === NO_ARTIST_ID || !text || ids.has(id))
      continue;
    ids.add(id);
    const origin = idText(e.portableOrigin);
    entries.push({ id, title, text, ...origin ? { portableOrigin: origin } : {} });
  }
  const defaultId = idText(selection.defaultId);
  const bySourceId = {};
  for (const [k, v] of Object.entries(asRecord(selection.bySourceId))) {
    const key = idText(k);
    const val = idText(v);
    if (!key || val !== NO_ARTIST_ID && !ids.has(val))
      continue;
    bySourceId[key] = val;
  }
  return { version: 1, entries, selection: { defaultId: ids.has(defaultId) ? defaultId : NO_ARTIST_ID, bySourceId } };
}
function createDefaultPersonaSettings() {
  return { selectedPersonaKey: "", profiles: {}, sourceScopes: {} };
}
function normalizePersonaSettings(value) {
  const r = asRecord(value);
  const profiles = {};
  for (const [k, v] of Object.entries(asRecord(r.profiles)))
    if (trimString(k) && v && typeof v === "object" && !Array.isArray(v))
      profiles[k] = jsonClone(v);
  const scopes = {};
  for (const [k, v] of Object.entries(asRecord(r.sourceScopes))) {
    if (!trimString(k))
      continue;
    scopes[k] = { personas: jsonClone(asRecord(asRecord(v).personas)) };
  }
  return { selectedPersonaKey: trimString(r.selectedPersonaKey), profiles, sourceScopes: scopes };
}
var CHARX_SETTING_FIELDS = [
  "nativeAssetVisibility",
  "freeOutfitGeneration",
  "freeCharacterGeneration",
  "rosterSelectionEnabled",
  "nsfwAlwaysEnabled",
  "forceAiChoiceCoordinates",
  "autoRemoveConflictingRegex",
  "fixedResolution",
  "fixedPositivePrompt",
  "negativePrompt",
  "animaPositivePrompt",
  "animaNegativePrompt"
];
var REMOVED_CHARX_SETTING_FIELDS = ["imageAutoGenerationEnabled", "imageGenerationCountPolicy", "stateAccumulationEnabled"];
var CHARACTER_DOCUMENT_VERSION = 2;
function createDefaultCharacterPrompt(characterId = "") {
  return {
    selectedSourceId: trimString(characterId),
    selectedCharacters: [],
    selectedLorebooks: {},
    workspaceDisabledLorebooks: {},
    activeModules: {},
    charxSettings: { overrides: {} },
    characterIdentityPrompts: {},
    basePromptGroups: {},
    characterForms: {},
    lorebookPrompts: {},
    lorebookPromptGenders: {},
    lorebookNegativePrompts: {},
    outfitPrompts: {},
    outfitPartFramingWeights: jsonClone(DEFAULT_OUTFIT_PART_FRAMING_WEIGHTS),
    characterReferences: {},
    seedSettings: {},
    customLorebookKeys: {},
    selectedArtistId: "",
    assetSelections: {},
    assetMetadata: {},
    artistExtractionAssetBySourceId: {},
    lorebookImageFilters: {},
    charxAssetRegexAnalysis: {}
  };
}
var CHARACTER_SCOPED_PROMPT_FIELDS = Object.freeze(Object.keys(createDefaultCharacterPrompt()));
var tagTable = filename_tag_table_default;
var FILENAME_TAG_TABLE = tagTable.rawRows.map(([tag, role, effect, ...aliases]) => ({ tag, role, effect, aliases }));
var FILENAME_RANKING_VOCAB = tagTable.rankingVocab;
// src/shared/contract/data/image-size-presets.json
var image_size_presets_default = [
  {
    id: 1,
    label: "Portrait 832 x 1216",
    width: 832,
    height: 1216
  },
  {
    id: 2,
    label: "Landscape 1216 x 832",
    width: 1216,
    height: 832
  },
  {
    id: 3,
    label: "Portrait 896 x 1152",
    width: 896,
    height: 1152
  },
  {
    id: 4,
    label: "Landscape 1152 x 896",
    width: 1152,
    height: 896
  },
  {
    id: 5,
    label: "Square 1024 x 1024",
    width: 1024,
    height: 1024
  }
];
// src/shared/contract/data/novelai-models.json
var novelai_models_default = {
  defaultModel: "nai-diffusion-5-full",
  models: [
    {
      value: "nai-diffusion-4-5-full",
      label: "nai-diffusion-4-5-full"
    },
    {
      value: "nai-diffusion-4-5-curated",
      label: "nai-diffusion-4-5-curated"
    },
    {
      value: "nai-diffusion-5-full",
      label: "nai-diffusion-5-full"
    },
    {
      value: "nai-diffusion-5-curated",
      label: "nai-diffusion-5-curated"
    }
  ]
};
// src/shared/contract/data/v5-directions.json
var v5_directions_default = {
  scenePresets: [
    {
      id: "scene-default",
      name: "삽화",
      instruction: "Write Camera once per illustration and only for camera position, one validated scene or body reference, and viewing direction. Use a scene reference when uncertain. Never repeat placement, action, Interaction, pose, body state, fluid, clothing, emotion, location content, or past events."
    },
    {
      id: "scene-pov",
      name: "pov 연출",
      instruction: "Stage every scene strictly through the persona's first-person view. Always include the persona in Actor Roster as the viewpoint participant, even when the persona's hands and arms are not visible. Even when other characters appear or drive the action, never switch to an external observer's or another character's viewpoint; frame them as seen from the persona's gaze direction, distance, and eye level. The persona is the story's viewpoint protagonist, not an externally observed Actor. Keep the required Persona Frame Placement and Actor Detail binding only for response-contract compliance: omit Persona facing and placement prose, and leave Persona actions, modifiers, freeTags, cumClear, injuryClear, poseInstruction, actionInstruction, objects, and objectInstruction empty. Express visible contact and relationships through Interaction and the other visible Actors. Select camera.pov option pov_hands only when the persona's hands or arms are visibly framed for action, contact, object manipulation, or spatial distance; otherwise leave this modifier unselected. Keep the persona's head, face, and full body out of frame. When multiple other characters are present, frame them together whenever feasible within the persona's natural field of view, with their actions and relationships clearly readable. Do not exclude or distribute them across images merely because of their number.",
      scenePresetId: "pov"
    },
    {
      id: "scene-ensemble",
      name: "다인 연출",
      instruction: "For each requested image independently, identify its depicted time and place from the full message, then identify every independent entity actually present there before matching registered candidates. Include people, robots, animals, monsters, summons, and other non-human entities regardless of registration. actor_candidates is an identity reference list, not a scene attendance list. Registration, appearance or outfit records, generation history, and continuity alone never establish presence. Match only scene-confirmed entities to actor_candidates; for each unmatched entity, follow the base Actor-selection contract to define generated_actor_proposals before referencing its free_N in actor_roster. Never substitute a similar registered character for an unmatched entity. Include every clearly present Actor together; do not distribute them across images depicting the same scene or merge casts from different times or places. Place required Interaction participants first, then every remaining confirmed Actor, registered or free. Lack of action, dialogue, or direct Interaction is not a reason to omit one. If the cast does not fit comfortably, widen the framing or adjust the arrangement instead of dropping an Actor. Give every included Actor occurrence its own Frame Placement and Actor Detail, and keep it visually distinguishable. Omission from an individual image description does not mean departure only when presence was established in the same continuous scene and context gives no evidence of departure. Exclude mere mentions, remembered or hypothetical people outside the depicted scene, remote speakers who are not physically present, Actors who have explicitly or clearly left, are off-screen, or belong to another scene. Do not invent or split Actor identities, or restore absent Actors; repeated visible depictions share candidateKey with distinct actorIds in one image or panel. Do not weaken required Interactions or create unreadable overcrowding merely to increase the Actor count. Before returning, verify both that every included Actor has scene-presence evidence and that no confirmed entity is omitted; do not add response fields for this check.",
      scenePresetId: "ensemble"
    },
    {
      id: "scene-comic",
      name: "카툰 연출",
      instruction: "Render each requested illustration as one coherent manga page. Let the scene's action, emotion, timing, and reveal drive bold variation in panel scale, shape, overlap, camera, focus, spacing, and visual hierarchy instead of defaulting to a uniform row, column, stack, or grid. Panels and Actors may break, overlay, or span boundaries when that strengthens the presentation. Keep the reading flow unmistakable even when the page is asymmetric, layered, or non-linear. Use only as many meaningful panels as the scene needs, and do not force color or monochrome treatment.",
      scenePresetId: "comic"
    }
  ],
  imageRatioPresets: [
    {
      id: "image-ratio-default",
      name: "기본",
      instruction: "Choose from visual flow, placement, action, gaze, environment, framing, crop, and negative space, never Actor count alone. If visible upper bodies align side by side as the main composition, choose sizeId 1. For parallel lying Actors, choose sizeId 1 when viewed from above; otherwise choose sizeId 2.",
      allowedSizeIds: [
        1,
        2,
        5
      ]
    },
    {
      id: "image-ratio-unspecified",
      name: "미지정",
      instruction: "Choose the sizeId that best fits the current illustration from the allowed candidates. Apply no additional aspect-ratio preference.",
      allowedSizeIds: [
        1,
        2,
        5
      ]
    }
  ],
  controls: {
    pov: [
      {
        id: "hands",
        label: "POV hands 필수",
        defaultEnabled: true,
        variables: {
          "preset.persona.hands": "required"
        },
        instructionSuffix: "POV hands are required in every illustration: frame the persona's hands or arms visibly and select camera.pov option pov_hands, even when the optional-selection guidance above would otherwise leave it unselected.",
        ref: "pov.hands"
      }
    ],
    ensemble: [],
    comic: [
      {
        id: "frame",
        label: "프레임",
        defaultEnabled: true,
        defaultValue: 0,
        presentation: "segmented",
        instructionPosition: "before-preset",
        variables: {},
        valueOptions: [
          {
            value: 0,
            label: "자유",
            variables: {
              "preset.presentation.orientation": "free"
            },
            instructionSuffix: "Frame Decision: Before composing any comic panels, independently choose either a portrait 832 × 1216 pixel frame or a landscape 1216 × 832 pixel frame for each illustration from its scene, action, emotion, timing, and reveal. Commit to that frame first, then compose the page and every panel within it. This frame decision is the highest-priority comic composition rule; other comic directions must fit the chosen frame. Do not use a square frame or let separate image-ratio preferences replace this decision."
          },
          {
            value: 1,
            label: "세로",
            variables: {
              "preset.presentation.orientation": "portrait"
            },
            instructionSuffix: "Frame Decision: Before composing any comic panels, fix every illustration to a portrait 832 × 1216 pixel frame, then compose the page and every panel within it. This frame decision is the highest-priority comic composition rule; other comic directions must fit this frame. Do not let separate image-ratio preferences replace it."
          },
          {
            value: 2,
            label: "가로",
            variables: {
              "preset.presentation.orientation": "landscape"
            },
            instructionSuffix: "Frame Decision: Before composing any comic panels, fix every illustration to a landscape 1216 × 832 pixel frame, then compose the page and every panel within it. This frame decision is the highest-priority comic composition rule; other comic directions must fit this frame. Do not let separate image-ratio preferences replace it."
          }
        ],
        ref: "comic.frame"
      },
      {
        id: "speech-bubble",
        label: "말풍선",
        defaultEnabled: true,
        variables: {
          "preset.dialogue.mode": "source_speech_bubble"
        },
        ref: "comic.speech-bubble"
      },
      {
        id: "minimum-panels",
        label: "최소 컷",
        defaultEnabled: false,
        variables: {},
        defaultValue: 2,
        valueOptions: [
          {
            value: 2,
            variables: {
              "preset.comic.panel_count": "minimum_2"
            },
            instructionSuffix: "Create at least 2 meaningful comic panels."
          },
          {
            value: 3,
            variables: {
              "preset.comic.panel_count": "minimum_3"
            },
            instructionSuffix: "Create at least 3 meaningful comic panels."
          },
          {
            value: 4,
            variables: {
              "preset.comic.panel_count": "minimum_4"
            },
            instructionSuffix: "Create at least 4 meaningful comic panels."
          }
        ],
        ref: "comic.minimum-panels"
      }
    ]
  },
  defaultUserDirections: {
    scene: {
      mode: "preset",
      selectedPresetId: "scene-default",
      presets: [
        {
          id: "scene-default",
          name: "삽화",
          instruction: "Write Camera once per illustration and only for camera position, one validated scene or body reference, and viewing direction. Use a scene reference when uncertain. Never repeat placement, action, Interaction, pose, body state, fluid, clothing, emotion, location content, or past events."
        },
        {
          id: "scene-pov",
          name: "pov 연출",
          instruction: "Stage every scene strictly through the persona's first-person view. Always include the persona in Actor Roster as the viewpoint participant, even when the persona's hands and arms are not visible. Even when other characters appear or drive the action, never switch to an external observer's or another character's viewpoint; frame them as seen from the persona's gaze direction, distance, and eye level. The persona is the story's viewpoint protagonist, not an externally observed Actor. Keep the required Persona Frame Placement and Actor Detail binding only for response-contract compliance: omit Persona facing and placement prose, and leave Persona actions, modifiers, freeTags, cumClear, injuryClear, poseInstruction, actionInstruction, objects, and objectInstruction empty. Express visible contact and relationships through Interaction and the other visible Actors. Select camera.pov option pov_hands only when the persona's hands or arms are visibly framed for action, contact, object manipulation, or spatial distance; otherwise leave this modifier unselected. Keep the persona's head, face, and full body out of frame. When multiple other characters are present, frame them together whenever feasible within the persona's natural field of view, with their actions and relationships clearly readable. Do not exclude or distribute them across images merely because of their number.",
          scenePresetId: "pov"
        },
        {
          id: "scene-ensemble",
          name: "다인 연출",
          instruction: "For each requested image independently, identify its depicted time and place from the full message, then identify every independent entity actually present there before matching registered candidates. Include people, robots, animals, monsters, summons, and other non-human entities regardless of registration. actor_candidates is an identity reference list, not a scene attendance list. Registration, appearance or outfit records, generation history, and continuity alone never establish presence. Match only scene-confirmed entities to actor_candidates; for each unmatched entity, follow the base Actor-selection contract to define generated_actor_proposals before referencing its free_N in actor_roster. Never substitute a similar registered character for an unmatched entity. Include every clearly present Actor together; do not distribute them across images depicting the same scene or merge casts from different times or places. Place required Interaction participants first, then every remaining confirmed Actor, registered or free. Lack of action, dialogue, or direct Interaction is not a reason to omit one. If the cast does not fit comfortably, widen the framing or adjust the arrangement instead of dropping an Actor. Give every included Actor occurrence its own Frame Placement and Actor Detail, and keep it visually distinguishable. Omission from an individual image description does not mean departure only when presence was established in the same continuous scene and context gives no evidence of departure. Exclude mere mentions, remembered or hypothetical people outside the depicted scene, remote speakers who are not physically present, Actors who have explicitly or clearly left, are off-screen, or belong to another scene. Do not invent or split Actor identities, or restore absent Actors; repeated visible depictions share candidateKey with distinct actorIds in one image or panel. Do not weaken required Interactions or create unreadable overcrowding merely to increase the Actor count. Before returning, verify both that every included Actor has scene-presence evidence and that no confirmed entity is omitted; do not add response fields for this check.",
          scenePresetId: "ensemble"
        },
        {
          id: "scene-comic",
          name: "카툰 연출",
          instruction: "Render each requested illustration as one coherent manga page. Let the scene's action, emotion, timing, and reveal drive bold variation in panel scale, shape, overlap, camera, focus, spacing, and visual hierarchy instead of defaulting to a uniform row, column, stack, or grid. Panels and Actors may break, overlay, or span boundaries when that strengthens the presentation. Keep the reading flow unmistakable even when the page is asymmetric, layered, or non-linear. Use only as many meaningful panels as the scene needs, and do not force color or monochrome treatment.",
          scenePresetId: "comic"
        }
      ],
      customText: "Write Camera once per illustration and only for camera position, one validated scene or body reference, and viewing direction. Use a scene reference when uncertain. Never repeat placement, action, Interaction, pose, body state, fluid, clothing, emotion, location content, or past events."
    },
    imageRatio: {
      mode: "preset",
      selectedPresetId: "image-ratio-default",
      presets: [
        {
          id: "image-ratio-default",
          name: "기본",
          instruction: "Choose from visual flow, placement, action, gaze, environment, framing, crop, and negative space, never Actor count alone. If visible upper bodies align side by side as the main composition, choose sizeId 1. For parallel lying Actors, choose sizeId 1 when viewed from above; otherwise choose sizeId 2.",
          allowedSizeIds: [
            1,
            2,
            5
          ]
        },
        {
          id: "image-ratio-unspecified",
          name: "미지정",
          instruction: "Choose the sizeId that best fits the current illustration from the allowed candidates. Apply no additional aspect-ratio preference.",
          allowedSizeIds: [
            1,
            2,
            5
          ]
        }
      ],
      customText: "Choose from visual flow, placement, action, gaze, environment, framing, crop, and negative space, never Actor count alone. If visible upper bodies align side by side as the main composition, choose sizeId 1. For parallel lying Actors, choose sizeId 1 when viewed from above; otherwise choose sizeId 2."
    }
  },
  legacyArtistCgPresetId: "artist-cg",
  legacyArtistCgSelectedId: "scene-artist-cg",
  maxPresets: 50,
  v5AnalyzerSizeIds: [
    1,
    2,
    5
  ]
};

// src/shared/contract/history.ts
var COUNT_MAX = Number.MAX_SAFE_INTEGER;
var HISTORY_TREE_FIELDS = ["chatKey", "entriesById", "slotsById", "messagesByKey"];
var HISTORY_ENTRY_FIELDS = [
  "entryId",
  "slotId",
  "kind",
  "assetName",
  "savedPath",
  "extension",
  "createdAt",
  "width",
  "height",
  "generationOrigin",
  "parentEntryId"
];
var HISTORY_SLOT_FIELDS = ["slotId", "messageKey", "slotIndex"];
var HISTORY_MESSAGE_FIELDS = ["messageKey", "messageId", "messageIndex", "mode", "activeRevisionId", "workflow", "revisions"];
var ILLUSTRATION_WORKFLOW_FIELDS = ["countPolicy", "requestedCount", "nativeAssetSuppressed", "assetHints", "lastError"];
var COUNT_POLICY_FIELDS = ["mode", "min", "max", "values"];
var COUNT_POLICY_VALUES_FIELDS = ["fixed", "min", "max"];
var ASSET_HINT_FIELDS = ["sourceMarkup", "sourceOffset"];
var HISTORY_REVISION_FIELDS = [
  "revisionId",
  "parentRevisionId",
  "status",
  "requestedCount",
  "error",
  "createdAt",
  "slotsById",
  "deletedSlotIndices"
];
var HISTORY_REVISION_SLOT_FIELDS = ["entryIds", "defaultEntryId"];
var TREE_FIELD_SET = new Set(HISTORY_TREE_FIELDS);
var ENTRY_FIELD_SET = new Set(HISTORY_ENTRY_FIELDS);
var SLOT_FIELD_SET = new Set(HISTORY_SLOT_FIELDS);
var MESSAGE_FIELD_SET = new Set(HISTORY_MESSAGE_FIELDS);
var WORKFLOW_FIELD_SET = new Set(ILLUSTRATION_WORKFLOW_FIELDS);
var COUNT_POLICY_FIELD_SET = new Set(COUNT_POLICY_FIELDS);
var COUNT_VALUES_FIELD_SET = new Set(COUNT_POLICY_VALUES_FIELDS);
var ASSET_HINT_FIELD_SET = new Set(ASSET_HINT_FIELDS);
var REVISION_FIELD_SET = new Set(HISTORY_REVISION_FIELDS);
var REVISION_SLOT_FIELD_SET = new Set(HISTORY_REVISION_SLOT_FIELDS);
var ISSUE_TEXT = {
  "unexpected-field": { en: "Field is not defined in the persisted History schema.", ko: "History 영속 스키마에 정의되지 않은 필드입니다." },
  "required-string": { en: "Must be a non-empty string.", ko: "비어 있지 않은 문자열이어야 합니다." },
  string: { en: "Must be a string.", ko: "문자열이어야 합니다." },
  "count-policy-record": { en: "Must be an object.", ko: "객체여야 합니다." },
  "count-policy-mode": { en: "Must be fixed or range.", ko: "fixed 또는 range여야 합니다." },
  "count-policy-count": { en: "Must be an integer from 1 to 9007199254740991.", ko: "1~9007199254740991 정수여야 합니다." },
  "count-policy-range": { en: "min cannot be greater than max.", ko: "min은 max보다 클 수 없습니다." },
  "count-values-record": { en: "Must be an object.", ko: "객체여야 합니다." },
  "count-values-count": { en: "Must be an integer from 1 to 9007199254740991.", ko: "1~9007199254740991 정수여야 합니다." },
  "workflow-record": { en: "Illustration messages require a workflow object.", ko: "삽화 메시지에는 workflow 객체가 필요합니다." },
  "workflow-requested-count": { en: "Must be an integer from 1 to 9007199254740991.", ko: "1~9007199254740991 정수여야 합니다." },
  "workflow-native-suppressed": { en: "Must be a boolean.", ko: "boolean이어야 합니다." },
  "workflow-asset-hints": { en: "Must be an array.", ko: "배열이어야 합니다." },
  "asset-hint-record": { en: "Must be an object.", ko: "객체여야 합니다." },
  "asset-hint-offset": { en: "Must be a safe integer of 0 or more.", ko: "0 이상의 안전한 정수여야 합니다." },
  "tree-record": { en: "The History tree must be an object.", ko: "History Tree는 객체여야 합니다." },
  "entries-record": { en: "Must be an object.", ko: "객체여야 합니다." },
  "slots-record": { en: "Must be an object.", ko: "객체여야 합니다." },
  "messages-record": { en: "Must be an object.", ko: "객체여야 합니다." },
  "entry-record": { en: "An entry must be an object.", ko: "엔트리는 객체여야 합니다." },
  "entry-key": { en: "entryId must match its entriesById key.", ko: "entriesById 키와 entryId가 일치해야 합니다." },
  "entry-kind": { en: "Must be original or generated.", ko: "original 또는 generated여야 합니다." },
  "entry-generation-origin": { en: "Must be initial, retry, reroll or regenerate.", ko: "initial, retry, reroll 또는 regenerate여야 합니다." },
  "entry-parent-entry-id": { en: "parentEntryId must be a non-empty string.", ko: "parentEntryId는 비어 있지 않은 문자열이어야 합니다." },
  "original-entry-generation-metadata": { en: "An original entry cannot have generation-only fields.", ko: "original 엔트리는 생성 전용 필드를 가질 수 없습니다." },
  "entry-asset-location-pair": { en: "savedPath and extension must be stored together.", ko: "savedPath와 extension은 함께 저장해야 합니다." },
  "entry-saved-path": { en: "savedPath can only hold a non-empty host asset key.", ko: "savedPath에는 비어 있지 않은 host asset key만 저장할 수 있습니다." },
  "entry-extension": { en: "extension must be lowercase alphanumeric without a dot.", ko: "extension은 점이 없는 소문자 영숫자여야 합니다." },
  "asset-reference": { en: "assetName cannot hold a URL, a raw token or HTML.", ko: "assetName에는 URL, raw 토큰 또는 HTML을 저장할 수 없습니다." },
  "entry-created-at": { en: "Must be a safe integer of 0 or more.", ko: "0 이상의 안전한 정수여야 합니다." },
  "entry-size": { en: "width/height must be integers from 0 to 8192.", ko: "width/height는 0~8192 정수여야 합니다." },
  "slot-record": { en: "A slot must be an object.", ko: "슬롯은 객체여야 합니다." },
  "slot-key": { en: "slotId must match its slotsById key.", ko: "slotsById 키와 slotId가 일치해야 합니다." },
  "slot-index": { en: "Must be a safe integer of 0 or more.", ko: "0 이상의 안전한 정수여야 합니다." },
  "slot-index-duplicate": { en: "slotIndex must be unique within a message.", ko: "같은 메시지 안에서 slotIndex는 고유해야 합니다." },
  "message-record": { en: "A message must be an object.", ko: "메시지는 객체여야 합니다." },
  "message-id-format": { en: "Only the real stable message id can be stored.", ko: "RisuAI 메시지의 실제 안정 ID만 저장할 수 있습니다." },
  "message-key": { en: "messageKey must match its messagesByKey key.", ko: "messagesByKey 키와 messageKey가 일치해야 합니다." },
  "message-index": { en: "Must be a safe integer of -1 or more.", ko: "-1 이상의 안전한 정수여야 합니다." },
  "chat-workflow": { en: "A chat message cannot store an illustration workflow.", ko: "chat 메시지에는 illustration workflow를 저장할 수 없습니다." },
  "message-mode": { en: "Must be chat or illustration.", ko: "chat 또는 illustration이어야 합니다." },
  "message-identity": { en: "messageKey must be derived from the stable messageId.", ko: "messageKey는 안정적인 messageId에서 만들어져야 합니다." },
  "revisions-array": { en: "Must be an array.", ko: "배열이어야 합니다." },
  "revision-record": { en: "A revision must be an object.", ko: "revision은 객체여야 합니다." },
  "revision-duplicate": { en: "revisionId must be unique within a message.", ko: "같은 메시지 안에서 revisionId는 고유해야 합니다." },
  "revision-root-parent": { en: "The first revision cannot have a parent.", ko: "첫 revision에는 부모가 없어야 합니다." },
  "revision-parent": { en: "Must point to an earlier revision of the same message.", ko: "앞에서 선언된 같은 메시지 revision을 가리켜야 합니다." },
  "revision-status": { en: "Must be complete or error.", ko: "complete 또는 error여야 합니다." },
  "revision-created-at": { en: "Must be a safe integer of 0 or more.", ko: "0 이상의 안전한 정수여야 합니다." },
  "revision-requested-count": { en: "An illustration revision requires a requestedCount from 1 to 9007199254740991.", ko: "삽화 revision에는 1~9007199254740991 requestedCount가 필요합니다." },
  "chat-revision-workflow": { en: "A chat revision cannot store illustration attempt results.", ko: "chat revision에는 삽화 시도 결과를 저장할 수 없습니다." },
  "deleted-slots": { en: "Deleted slots must be unique ascending positions that do not overlap live slots.", ko: "삭제 슬롯은 중복 없는 오름차순 위치이며 살아 있는 슬롯과 겹칠 수 없습니다." },
  "revision-slots": { en: "A committed revision requires at least one slot.", ko: "커밋된 revision에는 최소 하나의 슬롯이 필요합니다." },
  "revision-slot-record": { en: "Must be an object.", ko: "객체여야 합니다." },
  "revision-slot-owner": { en: "Must be a slot owned by the same message.", ko: "같은 메시지가 소유한 슬롯이어야 합니다." },
  "revision-entry-ids": { en: "Must be a non-empty array.", ko: "비어 있지 않은 배열이어야 합니다." },
  "revision-entry-duplicate": { en: "Duplicate entryId.", ko: "중복 entryId가 있습니다." },
  "revision-default-entry": { en: "Must point to an entry inside entryIds.", ko: "entryIds 안의 엔트리를 가리켜야 합니다." },
  "revision-entry-owner": { en: "Can only reference entries of the same slot.", ko: "같은 슬롯에 속한 엔트리만 참조할 수 있습니다." },
  "revision-entry-order": { en: "Must be ordered original first, then by creation time.", ko: "original 우선, 생성 시각 순으로 정렬되어야 합니다." },
  "active-revision": { en: "Must point to an existing revision.", ko: "존재하는 revision을 가리켜야 합니다." },
  "empty-active-revision": { en: "Must be empty when there are no revisions.", ko: "revision이 없으면 비어 있어야 합니다." },
  "slot-message": { en: "Must point to an existing message.", ko: "존재하는 메시지를 가리켜야 합니다." },
  "slot-orphan": { en: "Must be referenced by at least one revision.", ko: "최소 하나의 revision에서 참조되어야 합니다." },
  "chat-original": { en: "A chat slot requires exactly one original entry.", ko: "chat 슬롯에는 original 엔트리가 정확히 하나 필요합니다." },
  "illustration-original": { en: "An illustration slot cannot have an original entry.", ko: "삽화 슬롯은 original 엔트리를 가질 수 없습니다." },
  "generated-entry-cap": { en: "A slot can hold at most 99 generated entries.", ko: "generated 엔트리는 슬롯당 최대 99개입니다." },
  "entry-slot": { en: "Must point to an existing slot.", ko: "존재하는 슬롯을 가리켜야 합니다." },
  "entry-orphan": { en: "Must be referenced by at least one revision.", ko: "최소 하나의 revision에서 참조되어야 합니다." }
};
var HISTORY_ISSUE_CODES = Object.keys(ISSUE_TEXT);

// src/shared/contract/chat.ts
var UNLIMITED_IMAGE_COUNT = Number.MAX_SAFE_INTEGER;
var COUNT_MAX2 = UNLIMITED_IMAGE_COUNT;
function clampCount(value, fallback = 1, max = COUNT_MAX2) {
  const n = Number(value);
  return Math.min(max, Math.max(1, Number.isFinite(n) ? Math.round(n) : fallback));
}
function countRange(min, max, fallbackMin = 1, fallbackMax = 2, limit = COUNT_MAX2) {
  const a = clampCount(min, fallbackMin, limit);
  const b = clampCount(max, fallbackMax, limit);
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  return lo < hi ? { min: lo, max: hi } : hi < limit ? { min: lo, max: hi + 1 } : { min: lo - 1, max: hi };
}
function fixedCountPolicy(count = 1, limit = COUNT_MAX2) {
  const n = clampCount(count, 1, limit);
  return { mode: "fixed", min: n, max: n, values: { fixed: n, ...countRange(n, n, 1, 2, limit) } };
}
var UUID_SOURCE = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";
var UUID_PATTERN = new RegExp(`^${UUID_SOURCE}$`, "u");
var CONTINUITY_KEYS = ["scene", "characters", "modifierRefs", "outfitRefs", "nsfwPositions", "participants"];
var META_KEYS = new Set([
  "messageId",
  "messageIndex",
  "historyRevisionId",
  "historyRevisionOrder",
  "capturedAt",
  "updatedAt",
  "updatedAtChatIndex",
  "updatedAtMessageIndex",
  "updatedAtMessageId"
]);
var ZERO_DROP_KEYS = new Set(["cum_count", "_continuity_turn"]);
var CONTINUITY_KEY_SET = new Set(CONTINUITY_KEYS);
var PLAN_STATUSES = new Set(["idle", "generating", "complete", "error"]);
var CHAT_DATA_VERSION = 1;

// src/shared/contract/config.ts
var CONFIG_VERSION = 1;
var IMAGE_SIZE_PRESETS = image_size_presets_default;
var DEFAULT_IMAGE_SIZE_PRESET_ID = 1;
var V5_ANALYZER_SIZE_IDS = [1, 2, 5];
var CUSTOM_IMAGE_SIZE_MIN_ID = 1e9;
var IMAGE_SIZE_MIN = 64;
var IMAGE_SIZE_MAX = 2048;
var NOVELAI_MODELS = novelai_models_default.models;
var DEFAULT_NOVELAI_MODEL = novelai_models_default.defaultModel;
var CHARACTER_REFERENCE_TYPES = ["character", "style", "character&style"];
var NOVELAI_V5_MEDIUM_MODEL = "nai-diffusion-5-full-medium";
var NOVELAI_V5_FULL_MODEL = "nai-diffusion-5-full";
function isNovelAIMedium(config) {
  const m = trimString(config.naiModel);
  return m === NOVELAI_V5_MEDIUM_MODEL || m === NOVELAI_V5_FULL_MODEL && config.effort === "medium";
}
function normalizeNovelAIEffort(value) {
  return value === "medium" ? "medium" : "high";
}
function isNovelAIV5Model(model) {
  return /^nai-diffusion-5(?:-|$)/u.test(trimString(model));
}
var THINKING_LEVELS = ["minimal", "low", "medium", "high", "xhigh", "max"];
var DEFAULT_ANALYSIS_PROFILE = "v5-hybrid";
function normalizeAnalysisProfile(_value) {
  return DEFAULT_ANALYSIS_PROFILE;
}
var DEFAULT_GENERATION_PROVIDER = "novelai";
var PROVIDER_CAPABILITIES = Object.freeze({
  novelai: { label: "NovelAI", referenceUiMode: "full", outfitImageGeneration: "enabled", promptCodecId: "novelai-structured" },
  "comfy-ui": { label: "ComfyUI", referenceUiMode: "full", outfitImageGeneration: "enabled", promptCodecId: "anima-flat" }
});
function generationProviderFromLumiverse(providerId) {
  const id = trimString(providerId).toLowerCase();
  if (id === "novelai")
    return "novelai";
  if (id === "comfyui" || id === "comfy-ui")
    return "comfy-ui";
  return null;
}
function promptCodecForProvider(provider) {
  return PROVIDER_CAPABILITIES[provider].promptCodecId;
}
var v5Directions = v5_directions_default;
var V5_SCENE_PRESETS = v5Directions.scenePresets;
var V5_IMAGE_RATIO_PRESETS = v5Directions.imageRatioPresets;
var V5_SCENE_CONTROLS = v5Directions.controls;
var controlsByRef = new Map(Object.values(V5_SCENE_CONTROLS).flatMap((list) => list.map((c) => [c.ref, c])));
function cleanText(value) {
  return typeof value === "string" ? value.replace(/\r\n?/gu, `
`).trim() : "";
}
function scenePresetIdOf(value) {
  return value === "pov" || value === "ensemble" || value === "comic" ? value : undefined;
}
function controlValue(control, value) {
  if (control.valueOptions?.length) {
    const def = control.defaultValue;
    const matched = control.valueOptions.find((o) => o.value === value)?.value ?? (value === true ? def : undefined);
    return matched !== undefined ? control.defaultEnabled && matched === def ? undefined : matched : value === false && control.defaultEnabled ? false : undefined;
  }
  return typeof value === "boolean" && value !== control.defaultEnabled ? value : undefined;
}
function migrateLegacyControlOverrides(value) {
  const out = { ...asRecord(value) };
  if (!("comic.frame" in out) && typeof out["comic.landscape"] === "boolean")
    out["comic.frame"] = out["comic.landscape"] ? 2 : 1;
  delete out["comic.landscape"];
  return out;
}
function normalizeControlOverrides(value) {
  const out = {};
  for (const [ref, v] of Object.entries(migrateLegacyControlOverrides(value))) {
    const control = controlsByRef.get(ref);
    if (!control)
      continue;
    const n = controlValue(control, v);
    if (n !== undefined)
      out[ref] = n;
  }
  return Object.keys(out).length ? out : undefined;
}
function controlOverridesFor(scenePresetId, overrides) {
  if (!scenePresetId)
    return;
  const out = {};
  for (const control of V5_SCENE_CONTROLS[scenePresetId] ?? []) {
    const n = controlValue(control, overrides?.[control.ref]);
    if (n !== undefined)
      out[control.ref] = n;
  }
  return Object.keys(out).length ? out : undefined;
}
function normalizeCustomInstruction(value) {
  const r = asRecord(value);
  return { enabled: r.enabled === true && r.source !== "author-note", text: cleanText(r.text) };
}
function normalizeDirectionPreset(value, kind) {
  const r = asRecord(value);
  const id = typeof r.id === "string" ? r.id.trim().slice(0, 120) : "";
  const name = typeof r.name === "string" ? r.name.trim().slice(0, 80) : "";
  const migrated = kind === "scene" ? "scene-migrated-custom" : "image-ratio-migrated-custom";
  const artistCg = kind === "scene" && (id === v5Directions.legacyArtistCgSelectedId || r.scenePresetId === v5Directions.legacyArtistCgPresetId);
  if (!id || !name || id === migrated || artistCg)
    return null;
  const scene = kind === "scene" ? scenePresetIdOf(r.scenePresetId) : undefined;
  const overrides = scene ? controlOverridesFor(scene, normalizeControlOverrides(r.controlOverrides)) : undefined;
  const sizes = kind === "imageRatio" ? [...new Set(asArray(r.allowedSizeIds).filter((n) => Number.isInteger(n) && n >= 1 && n <= 5 || isCustomImageSizeId(n)))] : [];
  return {
    id,
    name,
    instruction: cleanText(r.instruction),
    ...kind === "scene" && r.customInstruction !== undefined ? { customInstruction: normalizeCustomInstruction(r.customInstruction) } : {},
    ...scene ? { scenePresetId: scene } : {},
    ...overrides ? { controlOverrides: overrides } : {},
    ...kind === "imageRatio" ? { allowedSizeIds: sizes.length ? sizes : [...V5_ANALYZER_SIZE_IDS] } : {}
  };
}
function selectDirectionPreset(setting, presetId) {
  const presets = setting.presets ?? [];
  const selected = presets.find((p) => p.id === presetId) ?? presets[0];
  return {
    mode: "preset",
    ...selected ? { selectedPresetId: selected.id } : {},
    presets,
    ...selected?.scenePresetId ? { presetId: selected.scenePresetId } : {},
    ...selected?.controlOverrides ? { controlOverrides: selected.controlOverrides } : {},
    customText: selected?.instruction ?? ""
  };
}
function isLegacyArtistCg(r) {
  if (r.presetId === v5Directions.legacyArtistCgPresetId)
    return true;
  const selected = typeof r.selectedPresetId === "string" ? r.selectedPresetId.trim() : "";
  if (selected === v5Directions.legacyArtistCgSelectedId)
    return true;
  return asArray(r.presets).some((p) => {
    const o = asRecord(p);
    return o.id === selected && o.scenePresetId === v5Directions.legacyArtistCgPresetId;
  });
}
function normalizeDirectionSetting(value, kind) {
  const r = asRecord(value);
  const builtIns = (kind === "scene" ? V5_SCENE_PRESETS : V5_IMAGE_RATIO_PRESETS).map((p) => jsonClone(p));
  const legacyArtistCg = kind === "scene" && isLegacyArtistCg(r);
  const ids = new Set;
  let presets = asArray(r.presets).slice(0, v5Directions.maxPresets).flatMap((p) => {
    const n = normalizeDirectionPreset(p, kind);
    if (!n || ids.has(n.id))
      return [];
    ids.add(n.id);
    return [n];
  });
  const rawOverrides = { ...asRecord(r.controlOverrides) };
  if (!("comic.speech-bubble" in rawOverrides) && r.comicSpeechBubbleEnabled === false)
    rawOverrides["comic.speech-bubble"] = false;
  const sceneId = kind === "scene" ? scenePresetIdOf(r.presetId) : undefined;
  const overrides = sceneId ? normalizeControlOverrides(rawOverrides) : undefined;
  if (presets.length) {
    presets = [...presets, ...builtIns.filter((b) => !presets.some((p) => p.id === b.id))];
    const target = sceneId ? presets.find((p) => p.id === r.selectedPresetId && p.scenePresetId === sceneId) ?? presets.find((p) => p.scenePresetId === sceneId) : undefined;
    if (sceneId && overrides)
      presets = presets.map((p) => p.id === target?.id ? { ...p, controlOverrides: overrides } : p);
    const selected2 = legacyArtistCg ? "scene-default" : sceneId ? target?.id : typeof r.selectedPresetId === "string" && presets.some((p) => p.id === r.selectedPresetId) ? r.selectedPresetId : presets[0].id;
    return selectDirectionPreset({ presets }, selected2);
  }
  const list = builtIns.map((p) => p.scenePresetId === sceneId && overrides ? { ...p, controlOverrides: overrides } : p);
  const selected = kind === "scene" && sceneId ? `scene-${sceneId}` : list[0]?.id;
  return selectDirectionPreset({ presets: list }, selected);
}
function normalizeV5UserDirections(value) {
  const r = asRecord(value);
  let scene = normalizeDirectionSetting(r.scene, "scene");
  const selected = scene.presets.find((p) => p.id === scene.selectedPresetId) ?? scene.presets[0];
  if (r.customInstruction !== undefined && selected && selected.customInstruction === undefined) {
    scene = selectDirectionPreset({ presets: scene.presets.map((p) => p.id === selected.id ? { ...p, customInstruction: normalizeCustomInstruction(r.customInstruction) } : p) }, selected.id);
  }
  return { scene, imageRatio: normalizeDirectionSetting(r.imageRatio, "imageRatio") };
}
function createDefaultV5UserDirections() {
  return jsonClone(v5Directions.defaultUserDirections);
}
var DEFAULT_ANALYZER_TIMEOUT_MS = 180000;
var ANALYZER_TIMEOUT_MIN_MS = 1000;
var ANALYZER_TIMEOUT_MAX_MS = 300000;
var DEFAULT_JEV_MODEL = "jev-latest";
function createDefaultCharxGenerationDefaults() {
  return {
    nativeAssetVisibility: "shown",
    freeOutfitGeneration: true,
    freeCharacterGeneration: true,
    nsfwAlwaysEnabled: false,
    forceAiChoiceCoordinates: true,
    autoRemoveConflictingRegex: false,
    fixedResolution: { enabled: false, sizeId: DEFAULT_IMAGE_SIZE_PRESET_ID },
    fixedPositivePrompt: "",
    negativePrompt: "",
    animaPositivePrompt: ANIMA_DEFAULT_POSITIVE_PROMPT,
    animaNegativePrompt: ANIMA_DEFAULT_NEGATIVE_PROMPT
  };
}
function createDefaultConfig() {
  return {
    version: CONFIG_VERSION,
    enabled: true,
    ui: { language: "en", developerModeEnabled: false, popupClickThroughProtectionEnabled: true, floatingGenerationCountEnabled: false, floatingGenerationCountPosition: null },
    analysis: { connectionId: "", model: "", temperature: 0.2, timeoutMs: DEFAULT_ANALYZER_TIMEOUT_MS, reasoning: { mode: "off", effort: "medium" }, jsonMode: true, vision: "auto", maxTokens: 0 },
    jevConnection: { connectionId: "", rosterSelectionDefault: false, model: DEFAULT_JEV_MODEL },
    novelai: {
      analysisProfile: DEFAULT_ANALYSIS_PROFILE,
      v5UserDirections: createDefaultV5UserDirections(),
      width: 832,
      height: 1216,
      sampler: "k_euler_ancestral",
      noiseSchedule: "karras",
      steps: 28,
      scale: 6,
      cfgRescale: 0.5,
      qualityToggle: true,
      effort: "high",
      useCoords: false,
      useOrder: true,
      characterReferenceEnabled: false,
      characterReferenceType: "character",
      characterReferenceStrength: 0.6,
      characterReferenceFidelity: 1,
      characterPrompts: [],
      negativePrompt: ""
    },
    image: { connectionId: "", provider: "", model: "", comfyuiWorkflowId: "", parameters: {} },
    animaArtists: createDefaultAnimaArtists(),
    characterPrompt: {
      overwriteExistingPrompts: false,
      characterReferenceBulkEnabled: false,
      personaGender: "male",
      malePersonaPrompt: DEFAULT_MALE_PERSONA_PROMPT,
      malePersonaNegativePrompt: "",
      personaSettings: createDefaultPersonaSettings(),
      fixedPositivePrompt: "",
      charxGenerationDefaults: createDefaultCharxGenerationDefaults(),
      artistPrompts: [],
      defaultArtistId: DEFAULT_SELECTED_ARTIST_ID
    },
    runtime: {
      customImageSizes: [],
      generationAutoRetryCount: 5,
      nsfwAlwaysEnabled: false,
      generationProvider: DEFAULT_GENERATION_PROVIDER,
      novelaiCallMode: "sequential",
      novelaiParallelIntervalSec: 0,
      chatImageWidthPercent: 70,
      comfyuiCompletionTimeoutMs: 600000,
      comfyuiCharacterReferenceEnabled: true,
      comfyuiOutfitReferenceEnabled: false
    }
  };
}
var DEFAULT_CONFIG = Object.freeze(createDefaultConfig());
function oneOf(value, allowed, fallback) {
  return allowed.includes(value) ? value : fallback;
}
function bool(value, fallback) {
  return typeof value === "boolean" ? value : fallback;
}
function normalizeCustomImageSizes(value) {
  if (!Array.isArray(value))
    return [];
  const ids = new Set;
  const sizes = new Set(IMAGE_SIZE_PRESETS.map((p) => `${p.width}x${p.height}`));
  return value.flatMap((item) => {
    if (!item || typeof item !== "object")
      return [];
    const { id, width, height } = item;
    const key = `${width}x${height}`;
    if (!isCustomImageSizeId(id) || ids.has(id) || validateImageSize(width, height) || sizes.has(key))
      return [];
    ids.add(id);
    sizes.add(key);
    return [{ id, width, height }];
  });
}
function isCustomImageSizeId(value) {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= CUSTOM_IMAGE_SIZE_MIN_ID;
}
function validateImageSize(width, height) {
  return [width, height].every((v) => Number.isInteger(v) && v >= IMAGE_SIZE_MIN && v <= IMAGE_SIZE_MAX) ? "" : "Enter integers between 64 and 2048 for width and height.";
}
function normalizeAnalysisExecution(value) {
  if (!value || typeof value !== "object" || Array.isArray(value))
    return;
  const r = value;
  const out = {};
  if (r.resolution === null)
    out.resolution = null;
  else if (r.resolution && typeof r.resolution === "object") {
    const { id, width, height } = r.resolution;
    const preset = IMAGE_SIZE_PRESETS.some((p) => p.id === id && p.width === width && p.height === height);
    if (preset || normalizeCustomImageSizes([{ id, width, height }]).length === 1)
      out.resolution = { id, width, height };
  }
  if (typeof r.aiCoordinates === "boolean")
    out.aiCoordinates = r.aiCoordinates;
  return Object.keys(out).length ? out : undefined;
}
function reasoningFromLegacy(raw) {
  const level = trimString(raw.thinkingLevel).toLowerCase();
  const effort = oneOf(level, THINKING_LEVELS, "medium");
  const mode = raw.thinkingMode === "default" ? "inherit" : raw.thinkingMode === "on" ? "custom" : raw.thinkingMode === "off" ? "off" : raw.thinkingEnabled === true ? "custom" : "off";
  return { mode, effort };
}
function normalizeAnalyzerSettings(value, fallback = DEFAULT_CONFIG.analysis) {
  let r = asRecord(value);
  const provider = trimString(r.provider);
  const map = asRecord(r.providerConfigMap);
  if (provider && isPlainObject(map[provider])) {
    const remembered = map[provider];
    r = { ...r };
    for (const k of ["model", "temperature", "timeoutMs", "thinkingEnabled", "thinkingMode", "thinkingLevel"])
      if (!hasOwn(r, k) && hasOwn(remembered, k))
        r[k] = jsonClone(remembered[k]);
  }
  const reasoning = isPlainObject(r.reasoning) ? { mode: oneOf(r.reasoning.mode, ["inherit", "off", "custom"], fallback.reasoning.mode), effort: oneOf(trimString(r.reasoning.effort).toLowerCase(), THINKING_LEVELS, fallback.reasoning.effort) } : hasOwn(r, "thinkingMode") || hasOwn(r, "thinkingEnabled") || hasOwn(r, "thinkingLevel") ? reasoningFromLegacy(r) : { ...fallback.reasoning };
  return {
    connectionId: trimString(r.connectionId),
    model: trimString(r.model),
    temperature: clampNumber(r.temperature, 0.2, 0, 2),
    timeoutMs: Math.round(clampNumber(r.timeoutMs, DEFAULT_ANALYZER_TIMEOUT_MS, ANALYZER_TIMEOUT_MIN_MS, ANALYZER_TIMEOUT_MAX_MS)),
    reasoning,
    jsonMode: r.jsonMode !== false,
    vision: oneOf(r.vision, ["auto", "supported", "unsupported"], "auto"),
    maxTokens: clampInt(r.maxTokens, 0, 0, 1e6)
  };
}
var REMOVED_CHARX_DEFAULT_FIELDS = REMOVED_CHARX_SETTING_FIELDS;
function withLegacyAssetVisibility(value) {
  if (!isPlainObject(value) || hasOwn(value, "nativeAssetVisibility"))
    return value;
  const revision = Number(asRecord(value.revisionByField).nativeAssetVisibility);
  const dirty = Object.values(asRecord(value.dirtyFieldsBySourceId)).some((v) => Array.isArray(v) && v.includes("nativeAssetVisibility"));
  return Number.isFinite(revision) && revision > 0 || dirty ? { ...value, nativeAssetVisibility: "hidden" } : value;
}
function normalizeCharxGenerationDefaults(value) {
  const merged = deepMergeOverDefaults(createDefaultCharxGenerationDefaults(), withLegacyAssetVisibility(value));
  const out = {};
  for (const f of CHARX_SETTING_FIELDS)
    if (hasOwn(merged, f))
      out[f] = merged[f];
  const known = new Set(CHARX_SETTING_FIELDS);
  if (isPlainObject(merged.revisionByField)) {
    const rev = Object.fromEntries(Object.entries(merged.revisionByField).filter(([k]) => !REMOVED_CHARX_DEFAULT_FIELDS.includes(k)));
    if (Object.keys(rev).length)
      out.revisionByField = rev;
  }
  if (isPlainObject(merged.dirtyFieldsBySourceId)) {
    const dirty = {};
    for (const [k, v] of Object.entries(merged.dirtyFieldsBySourceId)) {
      if (!Array.isArray(v))
        continue;
      const kept = v.filter((s) => !REMOVED_CHARX_DEFAULT_FIELDS.includes(String(s)) && known.has(String(s))).map(String);
      if (kept.length)
        dirty[k] = kept;
    }
    if (Object.keys(dirty).length)
      out.dirtyFieldsBySourceId = dirty;
  }
  return out;
}
function normalizeConfig(raw) {
  return normalizeConfigWithIssues(raw).config;
}
function normalizeConfigWithIssues(raw) {
  const issues = [];
  const input = isPlainObject(raw) ? jsonClone(raw) : {};
  if (raw !== undefined && raw !== null && !isPlainObject(raw))
    issues.push({ path: "$", code: "not-an-object", message: "Config is not an object; defaults used." });
  const defaults = createDefaultConfig();
  const merged = deepMergeOverDefaults(defaults, input);
  const ui = asRecord(merged.ui);
  const pos = asRecord(ui.floatingGenerationCountPosition);
  const hasPos = isPlainObject(ui.floatingGenerationCountPosition) && typeof pos.x === "number" && Number.isFinite(pos.x) && typeof pos.y === "number" && Number.isFinite(pos.y);
  const legacyNovelai = asRecord(input.novelai);
  const imageIn = asRecord(merged.image);
  const legacyModel = !hasOwn(asRecord(input.image), "model") ? trimString(legacyNovelai.naiModel) : "";
  const image = {
    connectionId: trimString(imageIn.connectionId),
    provider: trimString(imageIn.provider).toLowerCase() || (hasOwn(input, "image") ? "" : trimString(asRecord(input.runtime).generationProvider) === "novelai" ? "novelai" : trimString(asRecord(input.runtime).generationProvider) === "comfy-ui" ? "comfyui" : ""),
    model: trimString(imageIn.model) || legacyModel,
    comfyuiWorkflowId: trimString(imageIn.comfyuiWorkflowId),
    parameters: isPlainObject(imageIn.parameters) ? jsonClone(imageIn.parameters) : {}
  };
  const n = asRecord(merged.novelai);
  const d = defaults.novelai;
  const novelai = {
    analysisProfile: normalizeAnalysisProfile(n.analysisProfile),
    v5UserDirections: normalizeV5UserDirections(n.v5UserDirections),
    width: clampInt(n.width, d.width, IMAGE_SIZE_MIN, IMAGE_SIZE_MAX),
    height: clampInt(n.height, d.height, IMAGE_SIZE_MIN, IMAGE_SIZE_MAX),
    sampler: NOVELAI_SAMPLERS.some((s) => s.value === n.sampler) ? n.sampler : d.sampler,
    noiseSchedule: oneOf(n.noiseSchedule, NOVELAI_NOISE_SCHEDULES, "karras"),
    steps: clampInt(n.steps, d.steps, 1, 50),
    scale: clampNumber(n.scale, d.scale, 0, 20),
    cfgRescale: clampNumber(n.cfgRescale, d.cfgRescale, 0, 1),
    qualityToggle: bool(n.qualityToggle, d.qualityToggle),
    effort: normalizeNovelAIEffort(n.effort),
    useCoords: bool(n.useCoords, d.useCoords),
    useOrder: bool(n.useOrder, d.useOrder),
    characterReferenceEnabled: n.characterReferenceEnabled === true,
    characterReferenceType: oneOf(n.characterReferenceType, CHARACTER_REFERENCE_TYPES, "character"),
    characterReferenceStrength: clampNumber(n.characterReferenceStrength, 0.6, 0, 1),
    characterReferenceFidelity: clampNumber(n.characterReferenceFidelity, 1, 0, 1),
    characterPrompts: Array.isArray(n.characterPrompts) ? jsonClone(n.characterPrompts) : [],
    negativePrompt: typeof n.negativePrompt === "string" ? n.negativePrompt : ""
  };
  if (isNovelAIV5Model(image.model))
    novelai.characterReferenceEnabled = false;
  const jevRaw = asRecord(hasOwn(input, "jevConnection") ? input.jevConnection : merged.jevConnection);
  const jevConnection = {
    connectionId: trimString(jevRaw.connectionId),
    rosterSelectionDefault: typeof jevRaw.rosterSelectionDefault === "boolean" ? jevRaw.rosterSelectionDefault : jevRaw.selectionEnabled === true,
    model: typeof jevRaw.model === "string" ? jevRaw.model.trim() : DEFAULT_JEV_MODEL
  };
  const cp = asRecord(merged.characterPrompt);
  const characterPrompt = {
    overwriteExistingPrompts: cp.overwriteExistingPrompts === true,
    characterReferenceBulkEnabled: cp.characterReferenceBulkEnabled === true,
    personaGender: cp.personaGender === "female" ? "female" : "male",
    malePersonaPrompt: typeof cp.malePersonaPrompt === "string" ? cp.malePersonaPrompt : DEFAULT_MALE_PERSONA_PROMPT,
    malePersonaNegativePrompt: typeof cp.malePersonaNegativePrompt === "string" ? cp.malePersonaNegativePrompt : "",
    personaSettings: normalizePersonaSettings(cp.personaSettings),
    fixedPositivePrompt: typeof cp.fixedPositivePrompt === "string" ? cp.fixedPositivePrompt : "",
    charxGenerationDefaults: normalizeCharxGenerationDefaults(asRecord(input.characterPrompt).charxGenerationDefaults),
    ...Array.isArray(cp.assetRegexEntries) ? { assetRegexEntries: jsonClone(cp.assetRegexEntries) } : {},
    artistPrompts: asArray(cp.artistPrompts).filter(isPlainObject).map((e) => jsonClone(e)),
    defaultArtistId: trimString(cp.defaultArtistId) || DEFAULT_SELECTED_ARTIST_ID
  };
  const rt = asRecord(merged.runtime);
  const runtime = {
    customImageSizes: normalizeCustomImageSizes(rt.customImageSizes),
    generationAutoRetryCount: Math.max(0, Math.min(10, Math.floor(Number(rt.generationAutoRetryCount ?? 5) || 0))),
    nsfwAlwaysEnabled: rt.nsfwAlwaysEnabled === true,
    generationProvider: generationProviderFromLumiverse(image.provider) ?? DEFAULT_GENERATION_PROVIDER,
    novelaiCallMode: "sequential",
    novelaiParallelIntervalSec: clampInt(rt.novelaiParallelIntervalSec, 0, 0, 30),
    chatImageWidthPercent: clampInt(rt.chatImageWidthPercent, 70, 30, 100),
    comfyuiCompletionTimeoutMs: clampInt(rt.comfyuiCompletionTimeoutMs, 600000, 1000, 3600000),
    comfyuiCharacterReferenceEnabled: rt.comfyuiCharacterReferenceEnabled !== false,
    comfyuiOutfitReferenceEnabled: rt.comfyuiOutfitReferenceEnabled === true,
    ...normalizeAnalysisExecution(rt.analysisExecution) ? { analysisExecution: normalizeAnalysisExecution(rt.analysisExecution) } : {},
    ...rt.devPromptOnly === true ? { devPromptOnly: true } : {},
    ...rt.outfitAwarenessDisabled === true ? { outfitAwarenessDisabled: true } : {},
    ...rt.formDetectionDisabled === true ? { formDetectionDisabled: true } : {}
  };
  const config = {
    version: CONFIG_VERSION,
    enabled: input.enabled !== false,
    ui: {
      language: ui.language === "ko" ? "ko" : "en",
      developerModeEnabled: ui.developerModeEnabled === true,
      popupClickThroughProtectionEnabled: bool(ui.popupClickThroughProtectionEnabled, true),
      floatingGenerationCountEnabled: ui.floatingGenerationCountEnabled === true,
      floatingGenerationCountPosition: hasPos ? { x: Math.max(0, Math.min(1, pos.x)), y: Math.max(0, Math.min(1, pos.y)) } : null
    },
    analysis: normalizeAnalyzerSettings(input.analysis),
    jevConnection,
    novelai,
    image,
    animaArtists: normalizeAnimaArtists(merged.animaArtists),
    characterPrompt,
    runtime
  };
  if (hasOwn(input, "auxAnalysis"))
    issues.push({ path: "$.auxAnalysis", code: "dropped-field", message: "auxAnalysis is never used by Asset Maid; dropped." });
  return { config, issues };
}
function splitConfigForStorage(config) {
  const defaults = createDefaultConfig();
  const { negativePrompt: _n, characterPrompts: _c, ...novelaiModel } = config.novelai;
  const { negativePrompt: _dn, characterPrompts: _dc, ...novelaiModelDefaults } = defaults.novelai;
  const model = asRecord(diffAgainstDefaults({ analysis: config.analysis, jevConnection: config.jevConnection, novelai: novelaiModel, image: config.image }, { analysis: defaults.analysis, jevConnection: defaults.jevConnection, novelai: novelaiModelDefaults, image: defaults.image }));
  const { artistPrompts, defaultArtistId, ...cpSettings } = config.characterPrompt;
  const { artistPrompts: _a, defaultArtistId: _d, ...cpDefaults } = defaults.characterPrompt;
  const settings = asRecord(diffAgainstDefaults({ version: config.version, enabled: config.enabled, ui: config.ui, runtime: config.runtime, novelai: { negativePrompt: config.novelai.negativePrompt }, characterPrompt: cpSettings }, { version: defaults.version, enabled: defaults.enabled, ui: defaults.ui, runtime: defaults.runtime, novelai: { negativePrompt: defaults.novelai.negativePrompt }, characterPrompt: cpDefaults }));
  settings.ui = { ...asRecord(settings.ui), popupClickThroughProtectionEnabled: config.ui.popupClickThroughProtectionEnabled };
  const charxStored = asRecord(asRecord(settings.characterPrompt).charxGenerationDefaults);
  settings.characterPrompt = {
    ...asRecord(settings.characterPrompt),
    charxGenerationDefaults: { ...charxStored, nativeAssetVisibility: config.characterPrompt.charxGenerationDefaults.nativeAssetVisibility }
  };
  return {
    model,
    settings,
    artistsGlobal: { characterPrompt: { artistPrompts: jsonClone(artistPrompts), defaultArtistId } },
    animaArtists: { version: 1, entries: jsonClone(config.animaArtists.entries), selection: { defaultId: config.animaArtists.selection.defaultId, bySourceId: {} } }
  };
}
function mergeStoredConfig(parts) {
  const model = asRecord(parts.model);
  const settings = asRecord(parts.settings);
  const novelai = { ...asRecord(model.novelai), ...asRecord(settings.novelai) };
  const artists = asRecord(asRecord(parts.artistsGlobal).characterPrompt);
  const characterPrompt = { ...asRecord(settings.characterPrompt), ...parts.artistsGlobal ? { artistPrompts: asArray(artists.artistPrompts), defaultArtistId: artists.defaultArtistId } : {} };
  return normalizeConfig({
    ...settings,
    ...model,
    novelai,
    characterPrompt,
    ...parts.animaArtists ? { animaArtists: parts.animaArtists } : {}
  });
}
var CHARX_FIELD_SET = new Set(CHARX_SETTING_FIELDS);
function createDefaultChatImageGenerationSettings() {
  return { autoGenerationEnabled: true, countPolicy: fixedCountPolicy(1), analysisMode: "single", splitAnalysis: { totalCount: null, batchSize: 3 } };
}
var DEFAULT_CHAT_IMAGE_GENERATION_SETTINGS = Object.freeze(createDefaultChatImageGenerationSettings());
var DEFAULT_UI_STATE_SOURCE = Object.freeze({ activeTab: "assets", secondaryOpen: false, secondaryMode: "asset-picker", navigationView: "characters", activeOutfitByPromptKey: {}, activePersonaOutfitByPersonaKey: {} });
// src/shared/contract/storage.ts
var STORAGE_SCHEMA_PATH = "storage-schema.json";
var STORAGE_SCHEMA = "inlay-illustrator.storage";
var STORAGE_LAYOUT_VERSION = 1;
function safePathSegment(id) {
  const raw = trimString(id);
  if (!raw || raw === "." || raw === "..")
    throw new Error(`Invalid storage id: "${id}"`);
  return /^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/u.test(raw) ? raw : encodeURIComponent(raw).replace(/\./gu, "%2E");
}
var STORAGE_PATHS = {
  schema: STORAGE_SCHEMA_PATH,
  configModel: "config/model.json",
  configSettings: "config/settings.json",
  artistsGlobal: "config/artists-global.json",
  animaArtists: "config/anima-artists.json",
  chatImageGenerationSettings: "config/chat-image-generation-settings.json",
  uiState: "config/ui-state.json",
  assetReferenceBindings: "config/asset-reference-bindings.json",
  imagePromptOverrides: "config/image-prompt-overrides.json",
  sourceSelection: "config/source-selection.json",
  metadataTag: "config/metadata-tag.json",
  atelier: "config/atelier.json",
  legacyRawCatalog: "config/legacy/preset-raw-catalog.json",
  legacyAtelier: (stamp) => `config/legacy/atelier-${stamp}.json`,
  characterDocument: (characterId) => `characters/${safePathSegment(characterId)}/asset-maid.json`,
  characterMetadataCache: (characterId) => `characters/${safePathSegment(characterId)}/metadata-cache.json`,
  characterReferenceCrop: (characterId, cropName) => `characters/${safePathSegment(characterId)}/reference-crops/${safePathSegment(cropName)}.png`,
  characterAutoPick: (characterId) => `characters/${safePathSegment(characterId)}/autopick.json`,
  characterDir: (characterId) => `characters/${safePathSegment(characterId)}/`,
  chatData: (chatId) => `chats/${safePathSegment(chatId)}/chat-data.json`,
  chatDir: (chatId) => `chats/${safePathSegment(chatId)}/`,
  puppet: (imageId) => `puppets/${safePathSegment(imageId)}.json`,
  upload: (uploadId, extension) => `uploads/${safePathSegment(uploadId)}.${safePathSegment(extension.replace(/^\./u, "").toLowerCase() || "png")}`
};
var STORAGE_FILE_VERSIONS = Object.freeze({
  "config-model": CONFIG_VERSION,
  "config-settings": CONFIG_VERSION,
  "artists-global": ARTISTS_GLOBAL_VERSION,
  "anima-artists": 1,
  "chat-image-generation-settings": 1,
  "ui-state": 1,
  "asset-reference-bindings": 1,
  "image-prompt-overrides": 1,
  "source-selection": 1,
  "metadata-tag": 1,
  "character-document": CHARACTER_DOCUMENT_VERSION,
  "character-metadata-cache": 1,
  "chat-data": CHAT_DATA_VERSION
});
var STORAGE_MIGRATIONS = [
  {
    kind: "anima-artists",
    from: 0,
    to: 1,
    migrate: (raw) => {
      const list = normalizeAnimaArtists(isPlainObject(raw.animaArtists) ? raw.animaArtists : raw);
      return { ...list, selection: { ...list.selection, bySourceId: {} } };
    }
  },
  { kind: "artists-global", from: 0, to: 2, migrate: (raw) => ({ ...raw, ...migrateLegacyBuiltinArtists(raw) }) },
  { kind: "artists-global", from: 1, to: 2, migrate: (raw) => ({ ...raw, ...migrateLegacyBuiltinArtists(raw) }) },
  {
    kind: "character-document",
    from: 1,
    to: 2,
    migrate: (raw) => {
      const cp = asRecord(raw.characterPrompt);
      return trimString(cp.selectedArtistId) === LEGACY_DEFAULT_ARTIST_ID ? { ...raw, characterPrompt: { ...cp, selectedArtistId: "" } } : raw;
    }
  }
];
function storedVersion(raw) {
  const v = Number(asRecord(raw).version);
  return Number.isSafeInteger(v) && v >= 0 ? v : 0;
}
function migrateStoredFile(kind, raw, migrations = STORAGE_MIGRATIONS) {
  const target = STORAGE_FILE_VERSIONS[kind];
  let value = { ...asRecord(raw) };
  const from = storedVersion(value);
  if (from > target)
    return { value, fromVersion: from, toVersion: from, applied: [], tooNew: true };
  const applied = [];
  let version = from;
  while (version < target) {
    const step = migrations.find((m) => m.kind === kind && m.from === version);
    if (step) {
      value = step.migrate(value);
      applied.push(`${kind}:${step.from}->${step.to}`);
      version = step.to;
    } else
      version += 1;
  }
  return { value: { ...value, version: target }, fromVersion: from, toVersion: target, applied, tooNew: false };
}
var UNMAPPED_ASSET_MAID_KEYS = Object.freeze({
  "asset_maid:v1:active-instance": "Dropped: one extension instance per user worker.",
  "asset_maid:v1:runtime-logs": "Memory only (AM also keeps logs in memory, limit 250).",
  "asset_maid:v1:runtime:display-map": "Memory only (display state).",
  "asset_maid:v1:runtime:display-map-reverse": "Memory only (display state).",
  "asset_maid:v1:runtime:display-slots": "Memory only (display state).",
  "asset_maid:v1:runtime:display-slot-plans": "Memory only (display state).",
  "asset_maid:v1:runtime:zoom-regenerate-seed-fixed": "Memory only.",
  "asset_maid:v1:charx:display-meta": "Memory only; prompt overrides go to config/image-prompt-overrides.json.",
  "asset_maid:v1:charx:visual-continuity": "Virtual key; continuity lives in chats/<chatId>/chat-data.json.",
  "asset_maid:v1:config:chat-image-count": "Legacy; migrated into chat-image-generation-settings.",
  "asset_maid:v1:vertex-cache:*": "Dropped with Asset Maid's direct provider transport.",
  "asset_maid:v1:community-upload:*": "Dropped with the community Maid Library.",
  "asset_maid:v1:local:visitor-id": "Dropped with the community Maid Library.",
  "asset_maid:v1:local:community-owner-id": "Dropped with the community Maid Library.",
  "asset_maid:v1:portable-maintenance-completed": "No writer in Asset Maid 0.9.88; dropped."
});
// src/shared/contract/rpc.ts
var RPC_PROTOCOL_VERSION = 1;
var RPC_MESSAGE_TYPE = "inlay-illustrator:rpc";
var RPC_METHODS = [
  "session.hello",
  "session.getStatus",
  "session.closeHostDrawer",
  "config.get",
  "config.update",
  "connections.listImage",
  "connections.listImageModels",
  "image.testConnection",
  "logs.list",
  "logs.clear",
  "fork.settings.get",
  "fork.settings.set",
  "fork.inspector.list",
  "fork.inspector.clear",
  "fork.review.list",
  "fork.review.resolve",
  "fork.profiles.get",
  "fork.profiles.save",
  "fork.stream.preview",
  "fork.stream.reroll"
];
var RPC_EVENTS = [
  "status.changed",
  "config.changed",
  "log.appended",
  "notice",
  "error",
  "fork.settings.changed",
  "fork.inspector.appended",
  "fork.review.changed",
  "fork.profiles.changed"
];
var METHOD_SET = new Set(RPC_METHODS);
var EVENT_SET = new Set(RPC_EVENTS);
function isRpcMethod(value) {
  return typeof value === "string" && METHOD_SET.has(value);
}
function okResponse(request, result) {
  return { type: RPC_MESSAGE_TYPE, kind: "response", protocol: RPC_PROTOCOL_VERSION, requestId: request.requestId, method: request.method, ok: true, result };
}
function errorResponse(request, error) {
  return { type: RPC_MESSAGE_TYPE, kind: "response", protocol: RPC_PROTOCOL_VERSION, requestId: request.requestId, method: request.method, ok: false, error };
}
function createEvent(event, payload, seq) {
  return { type: RPC_MESSAGE_TYPE, kind: "event", protocol: RPC_PROTOCOL_VERSION, event, payload, seq };
}
function rpcError(code, message, extra = {}) {
  return { code, message, ...extra };
}
// src/shared/contract/atelier.ts
var PRESET_FORMAT = "asset-maid-preset";
var PRESET_MAX_BYTES = 2 * 1024 * 1024;
var ATELIER_MAX_TOTAL_BYTES = 16 * 1024 * 1024;
var BUILTIN_PRESET_JSON = JSON.stringify({ format: PRESET_FORMAT, title: "기본 프리셋", content: {} });
var ANALYSIS_RECORD_MAX_BYTES = 512 * 1024;
// src/shared/contract/fork.ts
var FORK_SETTINGS_PATH = "config/fork.json";
var FORK_PROFILES_DIR = "fork/profiles/";
var STREAM_PLACEHOLDER = "[[INLAY_IMAGE_RULES]]";
var MAX_STREAMING_PRESETS = 30;
var BLANK_CHARS = "\\s\\u2800\\u3164\\u115f\\u1160\\uffa0\\u200b-\\u200d\\u2060";
var EDGE_BLANKS = new RegExp(`^[${BLANK_CHARS}]+|[${BLANK_CHARS}]+$`, "gu");
function trimBlank(value) {
  return value.replace(EDGE_BLANKS, "");
}
function blankToSpace(value) {
  if (!value.includes("⠀"))
    return value;
  return value.replace(/⠀/gu, " ").replace(/[ \t]{2,}/gu, " ").replace(/ +,/gu, ",").trim();
}
var LEGACY_STREAM_INSTRUCTION = `[Illustration directives]
You can place illustrations inside your reply. An image model renders them; the reader only ever sees the finished picture, never these tags.

1. Character profiles. At the very start of your reply, for every character who will appear in an illustration and is NOT in the known list below, write one hidden profile:
<inlay-char name="Name">appearance tags</inlay-char>
Appearance tags are Danbooru-style and comma-separated, permanent look only: gender/count tag (1girl, 1boy), hair, eyes, skin, body, default outfit. No pose, expression, action or scene.
Known characters (already stored, do not describe again): {{known_characters}}

2. Illustrations. At a moment worth showing, on its own line, write:
{[Name1, Name2] count tags, rating, scene tags}
- Inside [ ]: names of the profiled characters visible in the picture, comma-separated. Use [] when no character is visible.
- Then Danbooru-style tags: first the count tags (1girl, 2girls, 1boy, solo, ...), then exactly one rating tag from: {{rating_tags}}, then the scene: pose, expression, action, clothing state, framing/camera, location, lighting.
- Never repeat appearance tags; they are inserted automatically.
- At most {{max_images}} illustrations per reply. Never mention profiles, tags or illustrations in the story text.`;
var LEGACY_STREAM_INSTRUCTION_V2 = `[Illustration directives]
You can place illustrations inside your reply. An anime image model that understands Danbooru tags renders them; the reader only sees the finished picture, never these tags.

Point of view: every illustration shows what {{user}} sees, through {{user}}'s own eyes. {{user}} is the camera, not a character: never write a profile for {{user}}, never put {{user}} inside [ ], never describe {{user}}'s looks. If part of {{user}}'s body is in frame, tag only that part (pov hands, holding hands, ...).

1. Character profiles. At the very start of your reply, for every character who will appear in an illustration and is NOT in the known list below, write one hidden profile:
<inlay-char name="Name">appearance tags</inlay-char>
Appearance tags: Danbooru tags, comma-separated, permanent look only, 8 to 15 tags.
- First the count tag: 1girl, 1boy or 1other.
- A character from an existing anime, game, manga or other franchise: next their exact Danbooru character tag and copyright tag, e.g. "ichika (blue archive), blue archive", then the few traits that identify them and their usual outfit.
- An original character: hair colour, length and style, eye colour, distinctive features (halo, horns, wings, ...), body type, usual outfit.
- No pose, expression, action, place or anything else that belongs to a scene.
Known characters (already stored, do not describe again): {{known_characters}}

2. Illustrations. At a moment worth showing, on its own line, write:
{[Name1, Name2] count tags, rating, scene tags}
- Inside [ ]: the profiled characters visible in the picture, comma-separated. Use [] when no character is visible (scenery).
- First the count tags of the visible characters (1girl, 2girls, 1boy, solo, ...). {{user}} is never counted.
- Then exactly one rating tag from: {{rating_tags}}.
- Then the scene, as Danbooru tags, in this order:
  a. camera: pov, framing (close-up, upper body, cowboy shot, full body, wide shot), angle (from above, from below, dutch angle) when it matters;
  b. background: indoors or outdoors, the exact place (classroom, cafe, alley, bedroom, city street, ...), at least four concrete things in it (brick wall, window, desk, trees, crowd, neon lights, ...), time of day, weather, lighting (sunlight, backlighting, dim lighting, sunset, ...);
  c. each visible character's expression, gaze, pose and action (smile, blush, looking at viewer, sitting, holding phone, reaching towards viewer, ...), and clothing changes.
- Tags only: no names and no sentences anywhere in the tags. Write "sleeve grab", not "she grabs my sleeve". Never repeat appearance tags; they are inserted automatically.
- At most {{max_images}} illustrations per reply. Never mention profiles, tags or illustrations in the story text.`;
var LEGACY_STREAM_INSTRUCTION_V3 = `[Illustration directives]
You can place illustrations inside your reply. An anime image model that understands Danbooru tags renders them; the reader only sees the finished picture, never these tags.

Point of view: every illustration shows what {{user}} sees, through {{user}}'s own eyes. {{user}} is the camera, not a character: never write a profile for {{user}}, never put {{user}} inside [ ], never describe {{user}}'s looks. If part of {{user}}'s body is in frame, tag only that part (pov hands, holding hands, ...).

1. Character profiles. At the very start of your reply, for every character who will appear in an illustration and is NOT in the known list below, write one hidden profile:
<inlay-char name="Name" tag="character tag">appearance tags</inlay-char>
- tag: only for a character from an existing anime, game, manga or other franchise: their Danbooru character tag, lowercase, normally the name followed by the franchise in parentheses, e.g. tag="ichika (blue archive)". Leave tag out for original characters.
- Appearance tags: Danbooru tags, comma-separated, permanent look only, 8 to 15 tags. First the count tag (1girl, 1boy or 1other), then hair colour, length and style, eye colour, distinctive features (halo, horns, wings, ...), body type, usual outfit.
- No pose, expression, action, place or anything else that belongs to a scene.
Known characters (already stored, do not describe again): {{known_characters}}

2. Illustrations. At a moment worth showing, on its own line, write:
{[Name1, Name2] count tags, rating, scene tags}
- Inside [ ]: the profiled characters visible in the picture, comma-separated. Use [] when no character is visible (scenery).
- First the count tags of the visible characters (1girl, 2girls, 1boy, solo, ...). {{user}} is never counted.
- Then exactly one rating tag from: {{rating_tags}}.
- Then the scene, as Danbooru tags, in this order:
  a. camera: pov, framing (close-up, upper body, cowboy shot, full body, wide shot), angle (from above, from below, dutch angle) when it matters;
  b. background: indoors or outdoors, the exact place (classroom, cafe, alley, bedroom, city street, ...), at least four concrete things in it (brick wall, window, desk, trees, crowd, neon lights, ...), time of day, weather, lighting (sunlight, backlighting, dim lighting, sunset, ...);
  c. each visible character's expression, gaze, pose and action (smile, blush, looking at viewer, sitting, holding phone, reaching towards viewer, ...), and clothing changes.
- Tags only: no names and no sentences anywhere in the tags. Write "sleeve grab", not "she grabs my sleeve". Never repeat appearance or character tags; they are inserted automatically.
- At most {{max_images}} illustrations per reply. Never mention profiles, tags or illustrations in the story text.`;
var LEGACY_STREAM_INSTRUCTION_V4 = `[Illustration directives]
You can place illustrations inside your reply. An anime image model that understands Danbooru tags renders them; the reader only sees the finished picture, never these tags.

Point of view: every illustration shows what {{user}} sees, through {{user}}'s own eyes. {{user}} is the camera, not a character: never write a profile for {{user}}, never put {{user}} inside [ ], never describe {{user}}'s looks. If part of {{user}}'s body is in frame, tag only that part (pov hands, holding hands, ...).

1. Character profiles. At the very start of your reply, for every character who will appear in an illustration and is NOT in the known list below, write two hidden profiles, their look and their usual outfit:
<inlay-char name="Name" tag="character tag">body tags</inlay-char>
<inlay-char name="Name.default">outfit tags</inlay-char>
- tag: only for a character from an existing anime, game, manga or other franchise: their Danbooru character tag, lowercase, normally the name followed by the franchise in parentheses, e.g. tag="ichika (blue archive)". Leave tag out for original characters.
- Body tags: Danbooru tags, comma-separated, permanent look only, 6 to 12 tags. First the count tag (1girl, 1boy or 1other), then hair colour, length and style, eye colour, distinctive features (halo, horns, wings, ...), body type. No clothing.
- Outfit tags: only clothes and accessories, 4 to 10 tags.
- When a character changes into an outfit that is not among their known outfits (swimsuit, pajamas, yukata, ...), write it before the illustration that shows it: <inlay-char name="Name.swimsuit">outfit tags</inlay-char>. Outfit names are one lowercase word.
- No pose, expression, action, place or anything else that belongs to a scene.
Known characters and their outfits (already stored, do not describe again): {{known_characters}}

2. Illustrations. At a moment worth showing, on its own line, write:
{[Name1, Name2.outfit] count tags, rating, scene tags}
- Inside [ ]: the profiled characters visible in the picture, comma-separated. Add .outfit to a name for what they wear right now, e.g. [Ichika.swimsuit, Asuna]; a name without .outfit wears their default outfit. Use [] when no character is visible (scenery).
- First the count tags of the visible characters (1girl, 2girls, 1boy, solo, ...). {{user}} is never counted.
- Then exactly one rating tag from: {{rating_tags}}.
- Then the scene, as Danbooru tags, in this order:
  a. camera: pov, framing (close-up, upper body, cowboy shot, full body, wide shot), angle (from above, from below, dutch angle) when it matters;
  b. background: indoors or outdoors, the exact place (classroom, cafe, alley, bedroom, city street, ...), at least four concrete things in it (brick wall, window, desk, trees, crowd, neon lights, ...), time of day, weather, lighting (sunlight, backlighting, dim lighting, sunset, ...);
  c. each visible character's expression, gaze, pose and action (smile, blush, looking at viewer, sitting, holding phone, reaching towards viewer, ...), and the state of their clothes (wet clothes, open jacket, ...).
- Tags only: no names and no sentences anywhere in the tags. Write "sleeve grab", not "she grabs my sleeve". Never repeat body, outfit or character tags; they are inserted automatically.
- At most {{max_images}} illustrations per reply. Never mention profiles, tags or illustrations in the story text.`;
var DEFAULT_STREAM_INSTRUCTION = `[Illustration directives]
You can place illustrations inside your reply. An anime image model that understands Danbooru tags renders them; the reader only sees the finished picture, never these tags.

{{persona_rules}}

1. Character profiles. At the very start of your reply, for every character who will appear in an illustration and is NOT in the known list below, write two hidden profiles, their look and their usual outfit:
<inlay-char name="Name" tag="character tag">body tags</inlay-char>
<inlay-char name="Name.default">outfit tags</inlay-char>
- tag: only for a character from an existing anime, game, manga or other franchise: their Danbooru character tag, lowercase, normally the name followed by the franchise in parentheses, e.g. tag="ichika (blue archive)". Leave tag out for original characters.
- Body tags: Danbooru tags, comma-separated, permanent look only, 6 to 12 tags. First the count tag (1girl, 1boy or 1other), then hair colour, length and style, eye colour, distinctive features (halo, horns, wings, ...), body type. No clothing.
- Outfit tags: only clothes and accessories, 4 to 10 tags.
- When a character changes into an outfit that is not among their known outfits (swimsuit, pajamas, yukata, ...), write it before the illustration that shows it: <inlay-char name="Name.swimsuit">outfit tags</inlay-char>. Outfit names are one lowercase word.
- No pose, expression, action, place or anything else that belongs to a scene.
Known characters and their outfits (already stored, do not describe again): {{known_characters}}

2. Illustrations. At a moment worth showing, on its own line, write:
{[Name1, Name2.outfit] count tags, rating, scene tags}
- Inside [ ]: the profiled characters visible in the picture, comma-separated. Add .outfit to a name for what they wear right now, e.g. [Ichika.swimsuit, Asuna]; a name without .outfit wears their default outfit. Use [] when no character is visible (scenery).
- First the count tags of the visible characters (1girl, 2girls, 1boy, solo, ...).
- Then exactly one rating tag from: {{rating_tags}}.
- Then the scene, as Danbooru tags, in this order:
  a. camera: pov, framing (close-up, upper body, cowboy shot, full body, wide shot), angle (from above, from below, dutch angle) when it matters;
  b. background: indoors or outdoors, the exact place (classroom, cafe, alley, bedroom, city street, ...), at least four concrete things in it (brick wall, window, desk, trees, crowd, neon lights, ...), time of day, weather, lighting (sunlight, backlighting, dim lighting, sunset, ...);
  c. each visible character's expression, gaze, pose and action (smile, blush, looking at viewer, sitting, holding phone, reaching towards viewer, ...), and the state of their clothes (wet clothes, open jacket, ...).
- Tags only: no names and no sentences anywhere in the tags. Write "sleeve grab", not "she grabs my sleeve". Never repeat body, outfit or character tags; they are inserted automatically.
- At most {{max_images}} illustrations per reply. Never mention profiles, tags or illustrations in the story text.`;
var STREAM_POV_RULES = "Point of view: every illustration shows what {{user}} sees, through {{user}}'s own eyes. {{user}} is the camera, not a character: never write a profile for {{user}}, never put {{user}} inside [ ], never describe {{user}}'s looks, never count {{user}} in the count tags. If part of {{user}}'s body is in frame, tag only that part (pov hands, holding hands, ...).";
var STREAM_PERSONA_RULES = `{{user}} (the user's own character) is drawn like every other character. Their look comes from {{user}}'s persona description you already have.
- If {{user}} is not in the known list below, write {{user}}'s profiles in this reply, even before {{user}} appears in an illustration: body tags as <inlay-char name="{{user}}">...</inlay-char> and their usual outfit as <inlay-char name="{{user}}.default">...</inlay-char>, following the same rules as for the other characters. New outfits for {{user}} work the same way too.
- When {{user}} is visible in an illustration, put {{user}} inside [ ] (with .outfit when needed) and count them in the count tags.
- An illustration may also show the scene through {{user}}'s own eyes: then leave {{user}} out of [ ] and the count tags, and tag only the parts of their body in frame (pov hands, holding hands, ...).`;
var DEFAULT_COMPOSE_TEMPLATE = "{quality}, {rating}, {before}, {character_tags}, {artist}, {appearance}, {after}. {description}";
var DEFAULT_NOVELAI_CHARACTER_TEMPLATE = "{gender}, {tag}, {tags}, {outfit}";
var LEGACY_CHARACTER_TEMPLATES = ["{tags}", "{tag}, {tags}"];
var LEGACY_COMPOSE_TEMPLATE = "{quality}, {before}, {rating}, {artist}, {characters}, {after}";
function streamImageTarget(generationProvider, model) {
  const novelai = generationProvider === "novelai";
  return { novelai, characterCaptions: novelai && /^nai-diffusion-(?:4|5)(?:-|$)/u.test(String(model ?? "").trim()) };
}
function novelaiDimension(value) {
  return Math.min(2048, Math.max(64, Math.round(value / 64) * 64));
}
function defaultStreamingSettings() {
  return {
    enabled: false,
    injection: "depth",
    depth: 1,
    instruction: DEFAULT_STREAM_INSTRUCTION,
    knownWithTags: false,
    personaProfiles: false,
    ratingTags: "general, sensitive, questionable, explicit, sfw, nsfw, safe",
    composeTemplate: DEFAULT_COMPOSE_TEMPLATE,
    characterTemplate: "{tag}, {tags}, {outfit}",
    artistTags: "",
    qualityTags: "",
    negativePrompt: "",
    escapeParentheses: true,
    novelaiCharacterPrompts: true,
    novelaiCharacterTemplate: DEFAULT_NOVELAI_CHARACTER_TEMPLATE,
    width: 832,
    height: 1216,
    connectionId: "",
    maxImagesPerReply: 3,
    keepTagsInHistory: true,
    reviewPrompts: false
  };
}
function defaultForkSettings() {
  return { version: 1, inspectorEnabled: true, blankToSpace: true, streaming: defaultStreamingSettings(), streamingPresets: [], activeStreamingPreset: "" };
}
var INJECTIONS = ["depth", "system-start", "placeholder-only"];
function rec(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}
function text(value, fallback = "") {
  return typeof value === "string" ? value : fallback;
}
function bool2(value, fallback) {
  return typeof value === "boolean" ? value : fallback;
}
function int(value, fallback, min, max) {
  const n = Math.round(Number(value));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}
function isLegacyInstruction(value) {
  const v = value.replace(/\r\n?/gu, `
`).trim();
  return v === LEGACY_STREAM_INSTRUCTION || v === LEGACY_STREAM_INSTRUCTION_V2 || v === LEGACY_STREAM_INSTRUCTION_V3 || v === LEGACY_STREAM_INSTRUCTION_V4;
}
function normalizeStreamingSettings(value) {
  const d = defaultStreamingSettings();
  const s = rec(value);
  return {
    enabled: bool2(s.enabled, d.enabled),
    injection: INJECTIONS.includes(s.injection) ? s.injection : d.injection,
    depth: int(s.depth, d.depth, 0, 50),
    instruction: !text(s.instruction).trim() || isLegacyInstruction(text(s.instruction)) ? d.instruction : text(s.instruction),
    knownWithTags: bool2(s.knownWithTags, d.knownWithTags),
    personaProfiles: bool2(s.personaProfiles, d.personaProfiles),
    ratingTags: typeof s.ratingTags === "string" ? s.ratingTags : d.ratingTags,
    composeTemplate: text(s.composeTemplate).trim() && text(s.composeTemplate).trim() !== LEGACY_COMPOSE_TEMPLATE ? text(s.composeTemplate) : d.composeTemplate,
    characterTemplate: text(s.characterTemplate).trim() && !LEGACY_CHARACTER_TEMPLATES.includes(text(s.characterTemplate).trim()) ? text(s.characterTemplate) : d.characterTemplate,
    artistTags: text(s.artistTags),
    qualityTags: text(s.qualityTags),
    negativePrompt: text(s.negativePrompt),
    escapeParentheses: bool2(s.escapeParentheses, d.escapeParentheses),
    novelaiCharacterPrompts: bool2(s.novelaiCharacterPrompts, d.novelaiCharacterPrompts),
    novelaiCharacterTemplate: text(s.novelaiCharacterTemplate).trim() ? text(s.novelaiCharacterTemplate) : d.novelaiCharacterTemplate,
    width: int(s.width, d.width, 64, 4096),
    height: int(s.height, d.height, 64, 4096),
    connectionId: text(s.connectionId),
    maxImagesPerReply: int(s.maxImagesPerReply, d.maxImagesPerReply, 1, 12),
    keepTagsInHistory: bool2(s.keepTagsInHistory, d.keepTagsInHistory),
    reviewPrompts: bool2(s.reviewPrompts, d.reviewPrompts)
  };
}
function normalizeForkSettings(value) {
  const d = defaultForkSettings();
  const s = rec(value);
  return {
    version: 1,
    inspectorEnabled: bool2(s.inspectorEnabled, d.inspectorEnabled),
    blankToSpace: bool2(s.blankToSpace, d.blankToSpace),
    streaming: normalizeStreamingSettings(s.streaming),
    ...normalizePresets(s.streamingPresets, s.activeStreamingPreset)
  };
}
function streamingPresetValues(settings) {
  const { enabled: _enabled, ...values } = normalizeStreamingSettings(settings);
  return values;
}
function newStreamingPresetId() {
  return `preset-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
function normalizeStreamingPreset(value) {
  const r = rec(value);
  const name = text(r.name).trim().slice(0, 80);
  if (!name)
    return null;
  return {
    id: text(r.id).trim() || newStreamingPresetId(),
    name,
    values: streamingPresetValues(normalizeStreamingSettings(r.values)),
    updatedAt: text(r.updatedAt) || new Date(0).toISOString()
  };
}
function normalizePresets(list, active) {
  const presets = [];
  const ids = new Set;
  for (const item of Array.isArray(list) ? list : []) {
    const preset = normalizeStreamingPreset(item);
    if (!preset || ids.has(preset.id))
      continue;
    ids.add(preset.id);
    presets.push(preset);
    if (presets.length >= MAX_STREAMING_PRESETS)
      break;
  }
  const id = text(active);
  return { streamingPresets: presets, activeStreamingPreset: ids.has(id) ? id : "" };
}
var DEFAULT_OUTFIT = "default";
function outfitKey(name) {
  return trimBlank(name).toLowerCase().replace(new RegExp(`[${BLANK_CHARS}_-]+`, "gu"), "");
}
var OUTFIT_SUFFIX = new RegExp(`^(.+?)\\.([^.${BLANK_CHARS}][^.]*)$`, "u");
function splitOutfitName(raw) {
  const value = trimBlank(raw);
  const m = OUTFIT_SUFFIX.exec(value);
  if (!m)
    return { name: value, outfit: "" };
  const name = trimBlank(m[1]);
  const outfit = trimBlank(m[2]);
  return name && outfit ? { name, outfit } : { name: value, outfit: "" };
}
function findProfileOutfit(profile, name) {
  const key = outfitKey(name);
  return key ? profile.outfits.find((o) => outfitKey(o.name) === key) ?? null : null;
}
function mergeModelProfiles(list, items, now = new Date().toISOString()) {
  const out = list.map((p) => ({ ...p, outfits: [...p.outfits] }));
  for (const item of items) {
    const name = trimBlank(item.name);
    const tags = trimBlank(item.tags);
    if (!name || !tags)
      continue;
    let idx = out.findIndex((p) => p.name.toLowerCase() === name.toLowerCase());
    if (!item.outfit) {
      if (idx < 0) {
        out.push({ name, aliases: item.aliases, tag: trimBlank(item.tag), tags, outfits: [], source: "llm", updatedAt: now });
        continue;
      }
      const old = out[idx];
      if (old.source === "user")
        continue;
      out[idx] = { ...old, tags, tag: trimBlank(item.tag) || old.tag, aliases: item.aliases.length ? item.aliases : old.aliases, updatedAt: now };
      continue;
    }
    if (idx < 0) {
      out.push({ name, aliases: [], tag: trimBlank(item.tag), tags: "", outfits: [], source: "llm", updatedAt: now });
      idx = out.length - 1;
    }
    const base = out[idx];
    const existing = findProfileOutfit(base, item.outfit);
    if (existing && base.source === "user")
      continue;
    const outfits = existing ? base.outfits.map((o) => o === existing ? { ...o, tags } : o) : [...base.outfits, { name: trimBlank(item.outfit), tags }];
    out[idx] = { ...base, outfits, tag: base.tag || (base.source === "user" ? "" : trimBlank(item.tag)), updatedAt: now };
  }
  return out;
}
function normalizeOutfits(value) {
  if (!Array.isArray(value))
    return [];
  const out = [];
  const seen = new Set;
  for (const item of value) {
    const r = rec(item);
    const name = text(r.name).trim();
    const key = outfitKey(name);
    if (!key || seen.has(key))
      continue;
    seen.add(key);
    out.push({ name, tags: text(r.tags).trim() });
  }
  return out.slice(0, 40);
}
function normalizeStreamProfile(value) {
  const r = rec(value);
  const name = text(r.name).trim();
  if (!name)
    return null;
  return {
    name,
    aliases: Array.isArray(r.aliases) ? r.aliases.map((a) => text(a).trim()).filter(Boolean).slice(0, 20) : [],
    tag: text(r.tag).trim(),
    tags: text(r.tags).trim(),
    outfits: normalizeOutfits(r.outfits),
    source: r.source === "user" ? "user" : "llm",
    updatedAt: text(r.updatedAt) || new Date(0).toISOString()
  };
}
function normalizeStreamProfiles(value) {
  const list = Array.isArray(value) ? value : Array.isArray(rec(value).profiles) ? rec(value).profiles : [];
  const out = [];
  const seen = new Set;
  for (const item of list) {
    const p = normalizeStreamProfile(item);
    if (!p)
      continue;
    const key = p.name.toLowerCase();
    if (seen.has(key))
      continue;
    seen.add(key);
    out.push(p);
  }
  return out.slice(0, 500);
}
function profileScopeKey(characterId, chatId) {
  const raw = characterId ? characterId : chatId ? `chat-${chatId}` : "global";
  return raw.replace(/[^A-Za-z0-9_.-]/gu, "_").slice(0, 120) || "global";
}
// src/backend/rpc/errors.ts
class RpcFailure extends Error {
  error;
  constructor(error, options) {
    super(error.message, options);
    this.name = "RpcFailure";
    this.error = error;
  }
}
function fail(code, message, extra = {}) {
  throw new RpcFailure(rpcError(code, message, extra));
}
function isAbortLike(error) {
  return error instanceof DOMException && error.name === "AbortError" || error instanceof Error && (error.name === "AbortError" || error.code === "ABORT_ERR");
}
function toRpcError(error) {
  if (error instanceof RpcFailure)
    return error.error;
  if (isAbortLike(error))
    return rpcError("cancelled", "The operation was cancelled.");
  const message = error instanceof Error ? error.message : String(error ?? "Unknown error");
  const detailCode = error && typeof error === "object" && typeof error.code === "string" ? String(error.code) : undefined;
  return rpcError("internal", message || "Unknown error", detailCode ? { detailCode } : {});
}

// src/backend/rpc/router.ts
function record(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : null;
}
function createRouter(options) {
  const { host, handlers } = options;
  function send(userId, frontendSessionId, envelope) {
    try {
      host.sendToFrontend(envelope, userId, frontendSessionId ? { frontendSessionId } : undefined);
    } catch {}
  }
  return {
    get methods() {
      return Object.keys(handlers).filter(isRpcMethod);
    },
    async handleFrontendMessage(payload, userId, frontendSessionId) {
      const message = record(payload);
      if (!message || message.type !== RPC_MESSAGE_TYPE || message.kind !== "request")
        return false;
      const requestId = typeof message.requestId === "string" ? message.requestId : "";
      const rawMethod = typeof message.method === "string" ? message.method : "";
      if (!requestId)
        return true;
      const method = rawMethod;
      const meta = { method, requestId, frontendSessionId };
      const reply = (error, logged = false) => {
        send(userId, frontendSessionId, errorResponse({ requestId, method }, error));
        if (!logged)
          options.onError?.(error, { ...meta, userId });
      };
      if (message.protocol !== RPC_PROTOCOL_VERSION) {
        reply(rpcError("protocol-mismatch", `Protocol ${String(message.protocol)} is not supported (backend speaks ${RPC_PROTOCOL_VERSION}). Reload the page.`, { details: { backend: RPC_PROTOCOL_VERSION, frontend: message.protocol } }));
        return true;
      }
      if (!isRpcMethod(rawMethod)) {
        reply(rpcError("unknown-method", `Unknown method: ${rawMethod || "(none)"}`));
        return true;
      }
      const handler = handlers[method];
      if (!handler) {
        reply(rpcError("unsupported", `${method} is not available in this version.`));
        return true;
      }
      const params = record(message.params);
      if (!params) {
        reply(rpcError("bad-request", "Request params must be an object."));
        return true;
      }
      if (method === "session.hello" && typeof params.clientId === "string")
        meta.clientId = params.clientId;
      let ctx = null;
      try {
        ctx = await options.getContext(userId, meta);
        const result = await handler(params, ctx);
        send(userId, frontendSessionId, okResponse({ requestId, method }, result ?? { ok: true }));
      } catch (error) {
        const rpc2 = toRpcError(error);
        let logged = false;
        try {
          if (rpc2.code !== "cancelled" && ctx) {
            ctx.log.append(rpc2.code === "internal" ? "error" : "warn", "rpc", `${method} failed: ${rpc2.message}`, { code: rpc2.code, detailCode: rpc2.detailCode });
            logged = true;
          }
        } catch {}
        reply(rpc2, logged);
      }
      return true;
    }
  };
}

// src/backend/services/util.ts
function asRecord2(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}
function asArray2(value) {
  return Array.isArray(value) ? value : [];
}
function str(value) {
  return typeof value === "string" ? value.trim() : typeof value === "number" && Number.isFinite(value) ? String(value) : "";
}
function errorMessage(error) {
  if (error instanceof Error)
    return error.message;
  if (typeof error === "string")
    return error;
  const message = asRecord2(error).message;
  return typeof message === "string" ? message : String(error ?? "Unknown error");
}
function abortError(reason) {
  return new DOMException(typeof reason === "string" && reason ? reason : "The operation was aborted.", "AbortError");
}
function throwIfAborted(signal) {
  if (signal?.aborted)
    throw abortError(signal.reason);
}
function sleep(ms, signal) {
  if (ms <= 0) {
    throwIfAborted(signal);
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    if (signal?.aborted)
      return reject(abortError(signal.reason));
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(abortError(signal?.reason));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}
function raceAbort(promise, signal) {
  if (!signal)
    return promise;
  if (signal.aborted) {
    promise.catch(() => {
      return;
    });
    return Promise.reject(abortError(signal.reason));
  }
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(abortError(signal.reason));
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then((value) => {
      signal.removeEventListener("abort", onAbort);
      resolve(value);
    }, (error) => {
      signal.removeEventListener("abort", onAbort);
      reject(error);
    });
  });
}

class KeyedQueue {
  tails = new Map;
  run(key, task) {
    const previous = this.tails.get(key) ?? Promise.resolve();
    const operation = previous.then(task);
    const tail = operation.then(() => {
      return;
    }, () => {
      return;
    });
    this.tails.set(key, tail);
    tail.then(() => {
      if (this.tails.get(key) === tail)
        this.tails.delete(key);
    });
    return operation;
  }
  get size() {
    return this.tails.size;
  }
}

class TtlCache {
  ttlMs;
  max;
  now;
  map = new Map;
  constructor(ttlMs, max = 128, now = Date.now) {
    this.ttlMs = ttlMs;
    this.max = max;
    this.now = now;
  }
  get(key) {
    const hit = this.map.get(key);
    if (!hit)
      return;
    if (this.now() - hit.at > this.ttlMs) {
      this.map.delete(key);
      return;
    }
    return hit.value;
  }
  set(key, value) {
    if (this.map.size >= this.max && !this.map.has(key)) {
      const oldest = this.map.keys().next().value;
      if (oldest !== undefined)
        this.map.delete(oldest);
    }
    this.map.set(key, { at: this.now(), value });
    return value;
  }
  delete(key) {
    this.map.delete(key);
  }
  clear(prefix) {
    if (prefix === undefined)
      this.map.clear();
    else
      for (const key of [...this.map.keys()])
        if (key.startsWith(prefix))
          this.map.delete(key);
  }
}
function deepMergePatch(base, patch) {
  if (patch === undefined)
    return base;
  if (!patch || typeof patch !== "object" || Array.isArray(patch) || !base || typeof base !== "object" || Array.isArray(base))
    return patch;
  const out = { ...base };
  for (const [key, value] of Object.entries(patch)) {
    if (key === "__proto__" || key === "constructor" || key === "prototype" || value === undefined)
      continue;
    out[key] = deepMergePatch(out[key], value);
  }
  return out;
}
function jsonClone2(value) {
  return value === undefined ? value : JSON.parse(JSON.stringify(value));
}

// src/backend/rpc/handlers/core.ts
var EXTENSION_VERSION = "0.10.0";
var REQUIRED_PERMISSIONS = ["generation", "interceptor", "image_gen", "chat_mutation", "images", "chats", "characters", "personas", "app_manipulation"];
function requireId(value, name) {
  const id = str(value);
  if (!id)
    fail("bad-request", `${name} is required.`);
  return id;
}
function nullsToDefaults(value, defaults) {
  if (value === null)
    return defaults === undefined ? undefined : jsonClone2(defaults);
  if (!value || typeof value !== "object" || Array.isArray(value))
    return value;
  const d = asRecord2(defaults);
  const out = {};
  for (const [key, v] of Object.entries(value)) {
    const next = nullsToDefaults(v, d[key]);
    if (next !== undefined)
      out[key] = next;
  }
  return out;
}
async function backendStatus(ctx) {
  const [config2, chat2] = await Promise.all([ctx.storage.loadConfig(), ctx.sources.getActiveChat()]);
  let missingPermissions = [];
  try {
    const perms = ctx.host.permissions;
    if (perms && typeof perms.getGranted === "function") {
      const granted = new Set(await perms.getGranted());
      missingPermissions = REQUIRED_PERMISSIONS.filter((p) => !granted.has(p));
    } else if (perms && typeof perms.has === "function") {
      missingPermissions = REQUIRED_PERMISSIONS.filter((p) => !perms.has(p));
    }
  } catch {
    missingPermissions = [];
  }
  return {
    ready: true,
    extensionVersion: EXTENSION_VERSION,
    activeChatId: chat2?.chatId ?? null,
    activeCharacterId: chat2?.characterId || null,
    activeGroupCharacterIds: chat2?.groupCharacterIds ?? [],
    missingPermissions,
    generationProvider: config2.runtime.generationProvider
  };
}
var coreHandlers = {
  async "session.hello"(params, ctx) {
    if (params.protocol !== RPC_PROTOCOL_VERSION) {
      fail("protocol-mismatch", `The page speaks protocol ${String(params.protocol)}, the backend ${RPC_PROTOCOL_VERSION}. Reload the page.`, { details: { backend: RPC_PROTOCOL_VERSION, frontend: params.protocol } });
    }
    return { protocol: RPC_PROTOCOL_VERSION, status: await backendStatus(ctx) };
  },
  "session.getStatus": (_params, ctx) => backendStatus(ctx),
  async "session.closeHostDrawer"(_params, ctx) {
    const ui = ctx.host.ui;
    try {
      await ui?.closeDrawer?.(ctx.userId ? { userId: ctx.userId } : undefined);
    } catch (error) {
      ctx.log.append("debug", "ui", `closeDrawer failed: ${error instanceof Error ? error.message : String(error)}`);
    }
    return { ok: true };
  },
  async "config.get"(_params, ctx) {
    return { config: await ctx.storage.loadConfig() };
  },
  async "config.update"(params, ctx) {
    const patch = asRecord2(params.patch);
    let providerHint = null;
    const imagePatch = asRecord2(patch.image);
    if (typeof imagePatch.connectionId === "string" && typeof imagePatch.provider !== "string") {
      const id = imagePatch.connectionId;
      const list = await ctx.images.listConnections().catch(() => []);
      const found = id ? list.find((c) => c.id === id) : list.find((c) => c.isDefault) ?? list[0];
      if (found)
        providerHint = found.provider;
    }
    const before = (await ctx.storage.loadConfig()).runtime.generationProvider;
    const config2 = await ctx.storage.updateConfig((current) => {
      const merged = nullsToDefaults(deepMergePatch(current, patch), createDefaultConfig());
      return providerHint !== null ? { ...merged, image: { ...merged.image, provider: providerHint } } : merged;
    });
    if (config2.runtime.generationProvider !== before)
      ctx.events.emit("status.changed", await backendStatus(ctx));
    return { config: config2 };
  },
  "connections.listImage": async (_p, ctx) => ({ connections: await ctx.images.listConnections() }),
  "connections.listImageModels": async (params, ctx) => ({ models: await ctx.images.listModels(requireId(params.connectionId, "connectionId")) }),
  "image.testConnection": (params, ctx) => ctx.images.testConnection(params.connectionId),
  "logs.list": (params, ctx) => ({ entries: ctx.log.list({ sinceSeq: params.sinceSeq, limit: params.limit }) }),
  "logs.clear"(_p, ctx) {
    ctx.log.clear();
    return { ok: true };
  }
};

// src/backend/fork/render-hook.ts
var installer = null;
var wanted = false;
function setRenderHookInstaller(install) {
  installer = install;
  if (wanted)
    install();
}
function ensureRenderHook() {
  wanted = true;
  installer?.();
}

// src/backend/fork/host-chat.ts
function toMessageView(raw, fallbackIndex) {
  const id = typeof raw.id === "string" ? raw.id : "";
  if (!id)
    return null;
  const isUser = raw.is_user === true;
  const role = raw.role === "system" || raw.role === "user" || raw.role === "assistant" ? raw.role : isUser ? "user" : "assistant";
  const content = typeof raw.content === "string" ? raw.content : "";
  const swipes = Array.isArray(raw.swipes) && raw.swipes.length ? raw.swipes.map((s) => typeof s === "string" ? s : "") : [content];
  const swipeId = Number.isSafeInteger(raw.swipe_id) && raw.swipe_id >= 0 && raw.swipe_id < swipes.length ? raw.swipe_id : 0;
  return {
    id,
    index: Number.isSafeInteger(raw.index_in_chat) ? raw.index_in_chat : fallbackIndex,
    role,
    isUser,
    name: typeof raw.name === "string" ? raw.name : "",
    swipeId,
    swipes,
    content,
    extra: raw.extra && typeof raw.extra === "object" && !Array.isArray(raw.extra) ? raw.extra : {}
  };
}
async function loadMessages(host, chatId) {
  const raw = await host.chat.getMessages(chatId);
  return (Array.isArray(raw) ? raw : []).flatMap((m, i) => {
    const v = toMessageView(m, i);
    return v ? [v] : [];
  });
}
function swipeContent(view, swipeIndex) {
  if (swipeIndex === view.swipeId)
    return view.content;
  return swipeIndex >= 0 && swipeIndex < view.swipes.length ? view.swipes[swipeIndex] : null;
}
async function writeSwipeContent(host, chatId, view, swipeIndex, content) {
  if (swipeIndex === view.swipeId) {
    await host.chat.updateMessage(chatId, view.id, { content, skipChunkRebuild: true });
    return;
  }
  const swipes = [...view.swipes];
  swipes[swipeIndex] = content;
  await host.chat.updateMessage(chatId, view.id, { swipes, skipChunkRebuild: true });
}

// src/backend/fork/stream-markup.ts
var BLANK_RUN = new RegExp(`[${BLANK_CHARS}]+`, "gu");
var STREAM_MARKER = "<!-- inlay_stream -->";
var STREAM_BLOCK_ATTR = "data-inlay-stream";
var STREAM_TAG_ATTR = "data-inlay-stream-tag";
var IMAGE_TAG = /\{\[([^\]{}\n]{0,400})\]([^{}]{0,4000}?)\}/g;
var PROFILE = /<inlay-char\b([^>]{0,400})>([\s\S]{0,4000}?)<\/inlay-char\s*>/gi;
var PROFILE_ATTR = /\b(name|aliases|tag)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
var BAKED_BLOCK = /<!-- inlay_stream -->[ \t]*\r?\n?<div\b[^>]*\bdata-inlay-stream="[^"]*"[^>]*>[\s\S]*?<\/div>/g;
var BAKED_TAG = /\bdata-inlay-stream-tag="([^"]*)"/;
function tagKey(raw) {
  return raw.replace(/\s+/gu, " ").trim();
}
function cleanTagText(value) {
  let s = trimBlank(value);
  if (s.startsWith("<") && s.endsWith(">"))
    s = trimBlank(s.slice(1, -1));
  return s.replace(/\s+/gu, " ");
}
function bakedRanges(text2) {
  if (!text2.includes("inlay_stream"))
    return [];
  const ranges = [];
  BAKED_BLOCK.lastIndex = 0;
  for (let m = BAKED_BLOCK.exec(text2);m; m = BAKED_BLOCK.exec(text2))
    ranges.push([m.index, m.index + m[0].length]);
  return ranges;
}
function findImageTags(text2) {
  const out = [];
  if (!text2.includes("{["))
    return out;
  const baked = bakedRanges(text2);
  IMAGE_TAG.lastIndex = 0;
  for (let m = IMAGE_TAG.exec(text2);m; m = IMAGE_TAG.exec(text2)) {
    const at = m.index;
    if (baked.some(([s, e]) => at >= s && at < e))
      continue;
    const names = m[1].split(",").map(trimBlank).filter(Boolean);
    out.push({ start: m.index, end: m.index + m[0].length, raw: m[0], key: tagKey(m[0]), names, tags: cleanTagText(m[2]) });
  }
  return out;
}
function findProfiles(text2) {
  const out = [];
  if (!/<inlay-char/i.test(text2))
    return out;
  PROFILE.lastIndex = 0;
  for (let m = PROFILE.exec(text2);m; m = PROFILE.exec(text2)) {
    let name = "";
    let tag = "";
    let aliases = [];
    PROFILE_ATTR.lastIndex = 0;
    for (let a = PROFILE_ATTR.exec(m[1]);a; a = PROFILE_ATTR.exec(m[1])) {
      const value = trimBlank(a[2] ?? a[3] ?? "");
      const attr = a[1].toLowerCase();
      if (attr === "name")
        name = value;
      else if (attr === "tag")
        tag = value.toLowerCase();
      else
        aliases = value.split(",").map(trimBlank).filter(Boolean);
    }
    const tags = cleanTagText(m[2]);
    const split = splitOutfitName(name);
    name = split.name;
    const paren = /^(.+?)\s*\(([^()]+)\)$/u.exec(name);
    if (paren) {
      if (!tag)
        tag = name.toLowerCase();
      name = trimBlank(paren[1]);
    }
    if (name && tags)
      out.push({ start: m.index, end: m.index + m[0].length, name, aliases, tag: trimBlank(tag).replace(BLANK_RUN, " "), tags, outfit: split.outfit });
  }
  return out;
}
function stripProfiles(text2) {
  if (!/<inlay-char/i.test(text2))
    return text2;
  PROFILE.lastIndex = 0;
  return text2.replace(PROFILE, "").replace(/^[ \t]*\r?\n/u, "");
}
function hideIncomplete(text2) {
  let out = text2;
  const openProfile = out.search(/<inlay-char\b(?![\s\S]*<\/inlay-char\s*>)[\s\S]*$/i);
  if (openProfile >= 0)
    out = out.slice(0, openProfile);
  out = out.replace(/<(?:i|in|inl|inla|inlay|inlay-|inlay-c|inlay-ch|inlay-cha|inlay-char)$/i, "");
  const open = out.lastIndexOf("{[");
  if (open >= 0 && !out.slice(open).includes("}"))
    out = out.slice(0, open);
  if (out.endsWith("{"))
    out = out.slice(0, -1);
  return out;
}
function splitCsv(value) {
  return value.split(",").map(trimBlank).filter(Boolean);
}
function matchKey(value) {
  return trimBlank(value).replace(BLANK_RUN, " ").toLowerCase();
}
function dedupeTags(tags) {
  const seen = new Set;
  let depth = 0;
  const out = [];
  for (const tag of tags) {
    const inGroup = depth > 0 || /[()[\]{}]/u.test(tag);
    for (const ch of tag)
      depth += ch === "(" || ch === "[" ? 1 : ch === ")" || ch === "]" ? -1 : 0;
    if (depth < 0)
      depth = 0;
    if (!inGroup) {
      const key = matchKey(tag);
      if (seen.has(key))
        continue;
      seen.add(key);
    }
    out.push(tag);
  }
  return out;
}
function joinCsv(parts) {
  return parts.join(", ");
}
function findProfile(name, profiles) {
  const n = matchKey(name);
  if (!n)
    return null;
  const exact = profiles.find((p) => matchKey(p.name) === n || p.aliases.some((a) => matchKey(a) === n));
  if (exact)
    return exact;
  const first = n.split(" ")[0];
  return profiles.find((p) => matchKey(p.name).split(" ")[0] === first || p.aliases.some((a) => matchKey(a) === first)) ?? null;
}
function resolveCharacter(raw, profiles) {
  const split = splitOutfitName(raw);
  const byBase = split.outfit ? findProfile(split.name, profiles) : null;
  const byFull = !byBase || matchKey(byBase.name) !== matchKey(split.name) ? exactProfile(raw, profiles) : null;
  const profile = byFull ?? byBase ?? findProfile(raw, profiles);
  const outfit = profile && !byFull ? split.outfit : "";
  if (!profile)
    return { profile: null, outfit, outfitTags: "", unknownOutfit: false };
  const worn = outfit ? findProfileOutfit(profile, outfit) : findProfileOutfit(profile, DEFAULT_OUTFIT);
  return { profile, outfit, outfitTags: worn?.tags ?? "", unknownOutfit: !!outfit && !worn };
}
function exactProfile(name, profiles) {
  const n = matchKey(name);
  return n ? profiles.find((p) => matchKey(p.name) === n || p.aliases.some((a) => matchKey(a) === n)) ?? null : null;
}
function isUserName(name, userName) {
  const n = matchKey(name);
  const u = matchKey(userName);
  if (!n || !u)
    return false;
  return n === u || n.split(" ")[0] === u.split(" ")[0] || n === "{{user}}" || n === "user";
}
var COUNT_TAG = /^(?:\d+\+?(?:girls?|boys?|others?)|solo|solo focus|multiple (?:girls|boys|others)|no humans)$/u;
function countPrefix(tags) {
  let n = 0;
  while (n < tags.length && COUNT_TAG.test(matchKey(tags[n])))
    n += 1;
  return n;
}
function withoutCountTags(tags) {
  return joinCsv(splitCsv(tags).filter((t) => !COUNT_TAG.test(matchKey(t))));
}
function genderWord(tags) {
  for (const t of splitCsv(tags)) {
    const k = matchKey(t);
    if (!COUNT_TAG.test(k))
      continue;
    if (/girl/u.test(k))
      return "girl";
    if (/boy/u.test(k))
      return "boy";
    if (/other/u.test(k))
      return "other";
  }
  return "";
}
function countTagsFor(genders) {
  const out = [];
  for (const [word, plural] of [["girl", "girls"], ["boy", "boys"], ["other", "others"]]) {
    const n = genders.filter((g) => g === word).length;
    if (n)
      out.push(n === 1 ? `1${word}` : `${Math.min(n, 6)}${n > 6 ? "+" : ""}${plural}`);
  }
  return out;
}
var COMPOSE_PART = /\{(quality|before|rating|artist|characters|character_tags|appearance|after|description)\}/gu;
var DESCRIPTION_START = new RegExp(`\\.[${BLANK_CHARS}]+(?=[\\p{Lu}"'“‘«])`, "u");
function splitDescription(text2) {
  const m = DESCRIPTION_START.exec(text2);
  if (!m)
    return { tags: text2, description: "" };
  return { tags: text2.slice(0, m.index), description: trimBlank(text2.slice(m.index + m[0].length)) };
}
function escapeTagParens(tag) {
  if (!/^[^()\\]+?[\s\u2800]\([^()]+\)$/u.test(tag))
    return tag;
  return tag.replace(/(?<!\\)\(/gu, "\\(").replace(/(?<!\\)\)/gu, "\\)");
}
function composeStreamPrompt(tag, settings, profiles, options = {}) {
  const novelai = options.target?.novelai === true;
  const captions = novelai && options.target?.characterCaptions === true && settings.novelaiCharacterPrompts;
  const split = splitDescription(tag.tags);
  const tags = splitCsv(split.tags);
  const ratings = new Set(splitCsv(settings.ratingTags).map(matchKey));
  const ratingIndex = tags.findIndex((t) => ratings.has(matchKey(t)));
  const leadingCounts = ratingIndex >= 0 ? ratingIndex : countPrefix(tags);
  const before = tags.slice(0, leadingCounts);
  const rating = ratingIndex >= 0 ? tags[ratingIndex] : "";
  const after = tags.slice(ratingIndex >= 0 ? ratingIndex + 1 : leadingCounts);
  const sceneCounts = tags.some((t) => COUNT_TAG.test(matchKey(t)));
  const missing = [];
  const characterParts = [];
  const characterTags = [];
  const appearances = [];
  const characters = [];
  const genders = [];
  const outfitSlot = settings.characterTemplate.includes("{outfit}");
  const naiOutfitSlot = settings.novelaiCharacterTemplate.includes("{outfit}");
  for (const name of tag.names) {
    if (!settings.personaProfiles && options.userName && (isUserName(name, options.userName) || isUserName(splitOutfitName(name).name, options.userName)))
      continue;
    const { profile, outfitTags, unknownOutfit } = resolveCharacter(name, profiles);
    if (!profile || !profile.tags && !profile.tag && !outfitTags) {
      missing.push(name);
      continue;
    }
    if (unknownOutfit)
      missing.push(name);
    if (captions) {
      if (characters.length >= 6)
        continue;
      const gender = genderWord(profile.tags);
      const naiBody = withoutCountTags(profile.tags);
      genders.push(gender);
      const filled2 = settings.novelaiCharacterTemplate.replace(/\{gender\}/gu, gender).replace(/\{name\}/gu, profile.name).replace(/\{tag\}/gu, profile.tag).replace(/\{tags\}/gu, naiOutfitSlot ? naiBody : joinCsv([naiBody, outfitTags].filter(Boolean))).replace(/\{outfit\}/gu, outfitTags);
      characters.push({ prompt: dedupeTags(filled2.split(",").map(trimBlank).filter(Boolean)).join(", "), negativePrompt: "" });
      continue;
    }
    const body = sceneCounts ? withoutCountTags(profile.tags) : profile.tags;
    const look = joinCsv([body, outfitTags].filter(Boolean));
    if (profile.tag)
      characterTags.push(profile.tag);
    if (look)
      appearances.push(look);
    characterParts.push(settings.characterTemplate.replace(/\{name\}/gu, profile.name).replace(/\{tag\}/gu, profile.tag).replace(/\{tags\}/gu, outfitSlot ? body : look).replace(/\{outfit\}/gu, outfitTags));
  }
  const parts = {
    quality: settings.qualityTags.trim(),
    before: joinCsv(captions && !sceneCounts ? [...before, ...countTagsFor(genders)] : before),
    rating,
    artist: settings.artistTags.trim(),
    characters: joinCsv(characterParts),
    character_tags: joinCsv(characterTags),
    appearance: joinCsv(appearances),
    after: joinCsv(after),
    description: split.description
  };
  const DESC = "\x00description\x00";
  const filled = settings.composeTemplate.replace(COMPOSE_PART, (_m, key) => key === "description" ? DESC : parts[key]);
  let pieces = dedupeTags(filled.split(",").map(trimBlank).filter(Boolean));
  if (settings.escapeParentheses && !novelai)
    pieces = pieces.map(escapeTagParens);
  let prompt = pieces.join(", ");
  if (prompt.includes(DESC)) {
    prompt = parts.description ? prompt.split(DESC).join(parts.description) : prompt.split(DESC).join("").replace(/[\s.,]+$/u, "").replace(/\.\s*,/gu, ",");
  } else if (parts.description) {
    prompt = `${prompt.replace(/[\s.,]+$/u, "")}. ${parts.description}`;
  }
  return { prompt: prompt.trim(), negativePrompt: settings.negativePrompt.trim(), missingProfiles: missing, parts, characters };
}
function escapeHtml(value) {
  return value.replace(/&/gu, "&amp;").replace(/"/gu, "&quot;").replace(/</gu, "&lt;").replace(/>/gu, "&gt;").replace(/\r\n?|\n/gu, "&#10;");
}
function escapeTagAttribute(value) {
  return escapeHtml(value).replace(/\{/gu, "&#123;").replace(/\}/gu, "&#125;").replace(/\[/gu, "&#91;").replace(/\]/gu, "&#93;");
}
function unescapeHtml(value) {
  return value.replace(/&#10;/gu, `
`).replace(/&#123;/gu, "{").replace(/&#125;/gu, "}").replace(/&#91;/gu, "[").replace(/&#93;/gu, "]").replace(/&lt;/gu, "<").replace(/&gt;/gu, ">").replace(/&quot;/gu, '"').replace(/&#39;/gu, "'").replace(/&amp;/gu, "&");
}
function streamImageLayout(width, height) {
  const w = Math.max(1, Math.round(width) || 832);
  const h = Math.max(1, Math.round(height) || 1216);
  const ratio = `${w}/${h}`;
  return {
    w,
    h,
    wrapper: "display:flex;flex-direction:column;align-items:center;margin:10px 0;width:100%;",
    frame: `position:relative;display:block;width:min(var(--ii-am-chat-image-width,70%),calc(min(994px,85vh)*${ratio}));max-width:100%;aspect-ratio:${ratio};overflow:hidden;border-radius:8px;`,
    img: `display:block;width:100%;height:auto;max-width:100%;max-height:none;aspect-ratio:${ratio};object-fit:contain;border-radius:8px;`
  };
}
var PLACEHOLDER_PIXEL = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGBgAAAABQABpfZFQAAAAABJRU5ErkJggg==";
function renderStreamImage(block) {
  const l = streamImageLayout(block.width, block.height);
  return `${STREAM_MARKER}
<div class="inlay-stream-image" ${STREAM_BLOCK_ATTR}="true" data-no-island ${STREAM_TAG_ATTR}="${escapeTagAttribute(block.tag)}" data-inlay-stream-image-id="${escapeHtml(block.imageId)}"` + ` style="${l.wrapper}">` + `<span class="inlay-stream-frame" style="${l.frame}">` + `<img class="inlay-stream-img" src="${escapeHtml(block.url)}" width="${l.w}" height="${l.h}" alt="Illustration" title="${escapeHtml(block.prompt)}" loading="lazy" decoding="async"` + ` style="${l.img}"/></span></div>`;
}
var PLACEHOLDER_TEXT = {
  queued: "Illustration queued",
  rendering: "Rendering illustration…",
  review: "Waiting for your prompt review",
  failed: "Illustration failed",
  cancelled: "Illustration cancelled",
  missing: "Illustration not rendered"
};
function renderPlaceholder(state, names, detail = "", width = 832, height = 1216) {
  const who = names.length ? ` · ${names.join(", ")}` : "";
  const tone = state === "failed" ? "var(--lumiverse-danger,#ef7f86)" : "var(--lumiverse-text-muted,#bca98c)";
  const label = escapeHtml(PLACEHOLDER_TEXT[state] + who);
  const box = `align-items:center;justify-content:center;text-align:center;padding:12px;box-sizing:border-box;border:1px dashed ${tone};border-radius:8px;color:${tone};font-size:.85em;background:color-mix(in srgb,${tone} 7%,transparent);`;
  const active = state === "queued" || state === "rendering" || state === "review";
  if (active) {
    const l = streamImageLayout(width, height);
    return `<div class="inlay-stream-placeholder" data-no-island data-inlay-stream-state="${state}" style="${l.wrapper}">` + `<span class="inlay-stream-frame" style="${l.frame}">` + `<img src="${PLACEHOLDER_PIXEL}" width="${l.w}" height="${l.h}" alt="" aria-hidden="true" style="${l.img}pointer-events:none;"/>` + `<span role="status" style="position:absolute;inset:0;display:flex;${box}">${label}</span></span></div>`;
  }
  const ratio = `${Math.max(1, width)}/${Math.max(1, height)}`;
  const info = detail ? `<br><small style="opacity:.75;">${escapeHtml(detail.slice(0, 200))}</small>` : "";
  return `<div class="inlay-stream-placeholder" data-no-island data-inlay-stream-state="${state}" style="display:flex;justify-content:center;margin:10px 0;width:100%;">` + `<span style="display:flex;width:min(var(--ii-am-chat-image-width,70%),calc(min(420px,45vh)*${ratio}));max-width:100%;min-height:56px;${box}">` + `${label}${info}</span></div>`;
}
function restoreStreamBlocks(text2, keepTags) {
  if (!text2.includes("inlay_stream"))
    return text2;
  BAKED_BLOCK.lastIndex = 0;
  return text2.replace(BAKED_BLOCK, (block) => {
    if (!keepTags)
      return "";
    const m = BAKED_TAG.exec(block);
    return m ? unescapeHtml(m[1]) : "";
  });
}
function removeImageTags(text2, keys) {
  return mapImageTags(text2, (tag) => keys && !keys.has(tag.key) ? tag.raw : "");
}
function mapImageTags(text2, replace) {
  const tags = findImageTags(text2);
  if (!tags.length)
    return text2;
  let out = "";
  let at = 0;
  for (const tag of tags) {
    out += text2.slice(at, tag.start) + replace(tag);
    at = tag.end;
  }
  return out + text2.slice(at);
}
function bakedStreamBlocks(text2) {
  const out = [];
  if (!text2.includes("inlay_stream"))
    return out;
  BAKED_BLOCK.lastIndex = 0;
  for (let m = BAKED_BLOCK.exec(text2);m; m = BAKED_BLOCK.exec(text2)) {
    const tag = BAKED_TAG.exec(m[0]);
    const id = /\bdata-inlay-stream-image-id="([^"]*)"/.exec(m[0]);
    out.push({ start: m.index, end: m.index + m[0].length, tag: tag ? unescapeHtml(tag[1]) : "", imageId: id ? unescapeHtml(id[1]) : "" });
  }
  return out;
}
function renderInstruction(settings, profiles, userName = "") {
  const shown = userName && !settings.personaProfiles ? profiles.filter((p) => !isUserName(p.name, userName)) : profiles;
  const withOutfits = shown.some((p) => p.outfits.length);
  const known = shown.length ? shown.map((p) => {
    const look = settings.knownWithTags && (p.tags || p.tag) ? ` (${[p.tag, p.tags].filter(Boolean).join(", ")})` : "";
    const outfits = p.outfits.length ? ` [outfits: ${p.outfits.map((o) => settings.knownWithTags && o.tags ? `${o.name}: ${o.tags}` : o.name).join(settings.knownWithTags ? "; " : ", ")}]` : "";
    return `${p.name}${look}${outfits}`;
  }).join(settings.knownWithTags || withOutfits ? "; " : ", ") : "none yet";
  const ratings = splitCsv(settings.ratingTags).join(", ") || "sfw, nsfw";
  const personaRules = settings.personaProfiles ? STREAM_PERSONA_RULES : STREAM_POV_RULES;
  return settings.instruction.replace(/\{\{persona_rules\}\}/gu, personaRules).replace(/\{\{known_characters\}\}/gu, known).replace(/\{\{rating_tags\}\}/gu, ratings).replace(/\{\{max_images\}\}/gu, String(settings.maxImagesPerReply)).replace(/\{\{user\}\}/giu, userName || "the user");
}

// src/backend/fork/streaming.ts
function rec2(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}
function str2(value) {
  return typeof value === "string" ? value : "";
}
function cancelledNow(job) {
  return job.state === "cancelled";
}
function errorText(error) {
  return error instanceof Error ? error.message : String(error);
}
function isAbort(error) {
  return !!error && typeof error === "object" && error.name === "AbortError";
}
function promptTitle(prompt, characters) {
  return [prompt, ...characters.map((c, i) => `Character ${i + 1}: ${c.prompt}`)].join(`
`);
}
var GEN_MAX_AGE_MS = 30 * 60000;
var STOP_FINALIZE_DELAY_MS = 1500;
function createStreamingController(services) {
  const fork2 = services.fork;
  const { host, log } = services;
  const gens = new Map;
  const jobsByChat = new Map;
  const scopeCache = new Map;
  const userNameCache = new Map;
  const writeChains = new Map;
  let queue = Promise.resolve();
  let disposed = false;
  const settings = () => fork2.settings.cached().streaming;
  const info = (message, details) => log.append("info", "stream", message, details);
  const warn = (message, details) => log.append("warn", "stream", message, details);
  function chatJobs(chatId) {
    let map = jobsByChat.get(chatId);
    if (!map)
      jobsByChat.set(chatId, map = new Map);
    return map;
  }
  function scopeFor(chatId) {
    const id = chatId ?? "";
    const cached = id ? scopeCache.get(id) : undefined;
    if (cached)
      return cached;
    const promise = (async () => {
      const chat2 = id ? await services.sources.getChat(id) : await services.sources.getActiveChat();
      if (!chat2)
        return { key: profileScopeKey(null, null), label: "No chat" };
      const key = profileScopeKey(null, chat2.chatId);
      if (chat2.groupCharacterIds.length)
        return { key, label: "this group chat" };
      let name = "";
      try {
        name = (await services.sources.getCharacter(chat2.characterId)).name;
      } catch {}
      return { key, label: name ? `this chat with ${name}` : "this chat" };
    })();
    if (id) {
      scopeCache.set(id, promise);
      promise.catch(() => scopeCache.delete(id));
    }
    return promise;
  }
  function userNameFor(chatId) {
    const id = chatId ?? "";
    const hit = userNameCache.get(id);
    if (hit && Date.now() - hit.at < 60000)
      return hit.name;
    const name = services.sources.getActivePersona(id || undefined).then((p) => p?.name ?? "").catch(() => "");
    userNameCache.set(id, { at: Date.now(), name });
    return name;
  }
  function prune() {
    const now = Date.now();
    for (const [id, gen] of gens)
      if (now - gen.startedAt > GEN_MAX_AGE_MS)
        gens.delete(id);
    for (const [chatId, map] of jobsByChat) {
      for (const [key, job] of map)
        if ((job.state === "done" || job.state === "failed" || job.state === "cancelled") && map.size > 200)
          map.delete(key);
      if (!map.size)
        jobsByChat.delete(chatId);
    }
  }
  function newGen(generationId, chatId, type, targetMessageId) {
    const s = normalizeStreamingSettings(settings());
    const scopeKey = scopeFor(chatId).then((scope) => scope.key);
    const gen = {
      generationId,
      chatId,
      type,
      targetMessageId,
      buffer: "",
      scanned: 0,
      seenTags: new Set,
      seenProfiles: new Set,
      overCap: new Set,
      scopeKey,
      userName: userNameFor(chatId),
      profiles: [],
      written: [],
      profilesReady: Promise.resolve(),
      settings: s,
      count: 0,
      ended: false,
      stopped: false,
      messageId: null,
      swipeId: null,
      startedAt: Date.now()
    };
    gen.profilesReady = scopeKey.then((key) => fork2.profiles.load(key)).then((list) => {
      gen.profiles = mergeModelProfiles(list, gen.written);
    }).catch((error) => {
      warn(`Profiles unavailable: ${errorText(error)}`);
    });
    gens.set(generationId, gen);
    prune();
    return gen;
  }
  function cancelJob(job, reason) {
    if (job.state === "done" || job.state === "failed" || job.state === "cancelled")
      return;
    job.state = "cancelled";
    job.error = reason;
    job.abort.abort();
  }
  function scan(gen, text2) {
    const profiles = findProfiles(text2);
    const fresh = profiles.filter((p) => !gen.seenProfiles.has(profileSeenKey(p)));
    if (fresh.length)
      storeProfiles(gen, fresh);
    for (const tag of findImageTags(text2)) {
      if (gen.seenTags.has(tag.key))
        continue;
      gen.seenTags.add(tag.key);
      if (gen.count >= gen.settings.maxImagesPerReply) {
        gen.overCap.add(tag.key);
        continue;
      }
      gen.count += 1;
      startJob(gen, tag);
    }
  }
  function storeProfiles(gen, found) {
    for (const p of found)
      gen.seenProfiles.add(profileSeenKey(p));
    const work = gen.userName.then(async (userName) => {
      const fresh = userName && !gen.settings.personaProfiles ? found.filter((p) => !isUserName(p.name, userName)) : found;
      if (!fresh.length)
        return;
      const items = fresh.map((p) => ({ name: p.name, aliases: p.aliases, tag: p.tag, tags: p.tags, outfit: p.outfit }));
      gen.written.push(...items);
      gen.profiles = mergeModelProfiles(gen.profiles, items);
      try {
        await fork2.profiles.upsertFromModel(await gen.scopeKey, items);
        info(`Stored ${fresh.length} character profile(s): ${fresh.map((p) => p.outfit ? `${p.name}.${p.outfit}` : p.name).join(", ")}`);
      } catch (error) {
        warn(`Could not store profiles: ${errorText(error)}`);
      }
    });
    gen.profilesReady = Promise.all([gen.profilesReady, work]).then(() => {
      return;
    }, () => {
      return;
    });
  }
  function profileSeenKey(p) {
    return `${p.name}\x00${p.outfit}`.toLowerCase();
  }
  function startJob(gen, tag, itemIndex) {
    const map = chatJobs(gen.chatId);
    const previous = map.get(tag.key);
    if (previous && itemIndex === undefined && previous.state !== "cancelled" && previous.state !== "failed")
      return previous;
    if (previous)
      cancelJob(previous, "replaced");
    const job = {
      key: tag.key,
      chatId: gen.chatId,
      generationId: gen.generationId,
      messageId: gen.messageId,
      swipeId: gen.swipeId,
      tag,
      state: "queued",
      width: gen.settings.width,
      height: gen.settings.height,
      prompt: "",
      result: null,
      error: "",
      abort: new AbortController,
      ...itemIndex !== undefined ? { itemIndex } : {}
    };
    map.set(tag.key, job);
    queue = queue.then(() => runJob(gen, job)).catch(() => {
      return;
    });
    return job;
  }
  async function runJob(gen, job) {
    if (disposed || job.state === "cancelled")
      return;
    await gen.profilesReady;
    if (cancelledNow(job))
      return;
    const s = gen.settings;
    const target = await imageTarget(s.connectionId);
    if (cancelledNow(job))
      return;
    const width = target.novelai ? novelaiDimension(s.width) : s.width;
    const height = target.novelai ? novelaiDimension(s.height) : s.height;
    job.width = width;
    job.height = height;
    const composed = composeStreamPrompt(job.tag, s, gen.profiles, { userName: await gen.userName, target });
    if (composed.missingProfiles.length)
      warn(`No profile for ${composed.missingProfiles.join(", ")}; rendering without their appearance.`);
    const cleanBlanks = fork2.settings.cached().blankToSpace;
    const clean = (value) => cleanBlanks ? blankToSpace(value) : value;
    let prompt = clean(composed.prompt);
    let negativePrompt = clean(composed.negativePrompt);
    let characters = composed.characters.map((c) => ({ prompt: clean(c.prompt), negativePrompt: clean(c.negativePrompt) }));
    job.prompt = promptTitle(prompt, characters);
    try {
      if (s.reviewPrompts) {
        job.state = "review";
        const decision = await fork2.review.request({ purpose: "stream", chatId: job.chatId, prompt, negativePrompt, characters, width, height, sourceTag: job.tag.raw }, job.abort.signal);
        if (decision.action === "skip") {
          job.state = "cancelled";
          job.error = "Skipped in review.";
          await afterJob(gen, job);
          return;
        }
        prompt = decision.prompt ?? prompt;
        negativePrompt = decision.negativePrompt ?? negativePrompt;
        if (decision.characters)
          characters = characters.map((c, i) => ({ prompt: decision.characters[i]?.prompt ?? c.prompt, negativePrompt: decision.characters[i]?.negativePrompt ?? c.negativePrompt }));
        job.prompt = promptTitle(prompt, characters);
      }
      job.state = "rendering";
      const request = {
        purpose: "chat",
        prompt,
        negativePrompt,
        width,
        height,
        ownerChatId: job.chatId,
        ...characters.length ? { novelai: { characters } } : {},
        ...s.connectionId ? { connectionId: s.connectionId } : {},
        forkPurpose: "stream",
        forkSource: { tag: job.tag.raw, names: job.tag.names, missingProfiles: composed.missingProfiles }
      };
      const result = await services.images.generate(request, { signal: job.abort.signal });
      if (job.state !== "rendering")
        return;
      job.result = { imageId: result.imageId, url: result.url, width: result.width || width, height: result.height || height };
      job.state = "done";
      info(`Illustration ready (${job.tag.names.join(", ") || "no characters"}).`);
    } catch (error) {
      if (job.state === "cancelled" || isAbort(error)) {
        job.state = "cancelled";
      } else {
        job.state = "failed";
        job.error = errorText(error);
        warn(`Illustration failed: ${job.error}`);
      }
    }
    await afterJob(gen, job);
  }
  async function imageTarget(connectionId) {
    try {
      const target = await services.images.resolveTarget(connectionId ? { connectionId } : {});
      return streamImageTarget(target.generationProvider, target.model);
    } catch {
      return streamImageTarget(null, null);
    }
  }
  async function afterJob(gen, job) {
    if (!job.messageId)
      return;
    if (job.state === "done" && job.result) {
      const block = renderStreamImage({ tag: job.tag.raw, imageId: job.result.imageId, url: job.result.url, width: job.result.width, height: job.result.height, prompt: job.prompt });
      await patchMessage(job.chatId, job.messageId, job.swipeId, (content) => replaceItem(content, job, block));
    } else if (job.state === "cancelled" && job.itemIndex === undefined) {
      await patchMessage(job.chatId, job.messageId, job.swipeId, (content) => removeImageTags(content, new Set([job.key])));
    }
  }
  function replaceItem(content, job, replacement) {
    if (job.itemIndex !== undefined) {
      const items = streamItems(content);
      const item = items[job.itemIndex];
      if (!item || tagKey(item.tag) !== job.key)
        return content;
      return content.slice(0, item.start) + replacement + content.slice(item.end);
    }
    let done = false;
    return mapImageTags(content, (tag) => {
      if (done || tag.key !== job.key)
        return tag.raw;
      done = true;
      return replacement;
    });
  }
  async function patchMessage(chatId, messageId, swipeId, transform) {
    const key = `${chatId}\x00${messageId}`;
    const run = async () => {
      const view = (await loadMessages(host, chatId)).find((m) => m.id === messageId);
      if (!view)
        return;
      const index = swipeId ?? view.swipeId;
      const before = swipeContent(view, index);
      if (before === null)
        return;
      const after = transform(before);
      if (after === before)
        return;
      await writeSwipeContent(host, chatId, view, index, after);
    };
    const next = (writeChains.get(key) ?? Promise.resolve()).then(run, run);
    writeChains.set(key, next.catch(() => {
      return;
    }));
    try {
      await next;
    } catch (error) {
      warn(`Could not update message ${messageId}: ${errorText(error)}`);
    } finally {
      if (writeChains.get(key) === next)
        writeChains.delete(key);
    }
  }
  function finalizeContent(gen, content) {
    const map = chatJobs(gen.chatId);
    let out = stripProfiles(content);
    out = mapImageTags(out, (tag) => {
      if (gen.overCap.has(tag.key))
        return "";
      const job = map.get(tag.key);
      if (!job)
        return gen.seenTags.has(tag.key) ? "" : tag.raw;
      if (job.state === "done" && job.result) {
        return renderStreamImage({ tag: tag.raw, imageId: job.result.imageId, url: job.result.url, width: job.result.width, height: job.result.height, prompt: job.prompt });
      }
      if (job.state === "cancelled")
        return "";
      return tag.raw;
    });
    return out.replace(/\n{3,}/gu, `

`);
  }
  async function finalize(gen, messageId) {
    const view = (await loadMessages(host, gen.chatId)).find((m) => m.id === messageId);
    const swipeId = view?.swipeId ?? 0;
    gen.messageId = messageId;
    gen.swipeId = swipeId;
    for (const job of chatJobs(gen.chatId).values()) {
      if (job.generationId === gen.generationId) {
        job.messageId = messageId;
        job.swipeId = swipeId;
      }
    }
    await gen.profilesReady;
    await patchMessage(gen.chatId, messageId, swipeId, (content) => finalizeContent(gen, content));
  }
  function streamItems(content) {
    const items = [
      ...bakedStreamBlocks(content).map((b) => ({ start: b.start, end: b.end, tag: b.tag })),
      ...findImageTags(content).map((t) => ({ start: t.start, end: t.end, tag: t.raw }))
    ];
    return items.sort((a, b) => a.start - b.start);
  }
  function cancelForMessage(chatId, messageId, filter = () => true) {
    const cancelled = [];
    for (const job of chatJobs(chatId).values()) {
      if (job.messageId === messageId && filter(job) && job.state !== "done" && job.state !== "failed" && job.state !== "cancelled") {
        cancelJob(job, "swiped away");
        cancelled.push(job);
      }
    }
    return cancelled;
  }
  const controller = {
    enabled: () => settings().enabled,
    onGenerationStarted(payload) {
      const p = rec2(payload);
      const generationId = str2(p.generationId);
      const chatId = str2(p.chatId);
      const type = str2(p.generationType);
      if (!generationId || !chatId || !settings().enabled || type === "impersonate")
        return;
      const target = str2(p.targetMessageId);
      if (target) {
        const cancelled = cancelForMessage(chatId, target);
        if (cancelled.length)
          info(`Cancelled ${cancelled.length} unfinished illustration(s): the reply is being regenerated.`);
      }
      newGen(generationId, chatId, type, target);
    },
    onToken(payload) {
      const p = rec2(payload);
      if (p.type === "reasoning")
        return;
      const generationId = str2(p.generationId);
      let gen = gens.get(generationId);
      if (!gen) {
        if (!settings().enabled || !generationId || !str2(p.chatId))
          return;
        gen = newGen(generationId, str2(p.chatId), "", "");
      }
      if (gen.ended || gen.stopped)
        return;
      const token = str2(p.token);
      if (!token)
        return;
      gen.buffer += token;
      if (!token.includes("}") && !token.includes(">"))
        return;
      scan(gen, gen.buffer);
    },
    async onGenerationEnded(payload) {
      const p = rec2(payload);
      const generationId = str2(p.generationId);
      const chatId = str2(p.chatId);
      let gen = gens.get(generationId);
      if (!gen) {
        const type = str2(p.generationType);
        if (!settings().enabled || !chatId || type === "impersonate")
          return;
        const content2 = str2(p.content);
        if (!content2.includes("{[") && !/<inlay-char/i.test(content2))
          return;
        gen = newGen(generationId, chatId, type, "");
      }
      gen.ended = true;
      if (p.error) {
        for (const job of chatJobs(gen.chatId).values())
          if (job.generationId === gen.generationId)
            cancelJob(job, "generation failed");
        gens.delete(gen.generationId);
        return;
      }
      const content = str2(p.content) || gen.buffer;
      scan(gen, content);
      const messageId = str2(p.messageId);
      if (!messageId)
        return;
      await finalize(gen, messageId);
    },
    async onGenerationStopped(payload) {
      const p = rec2(payload);
      const gen = gens.get(str2(p.generationId));
      if (!gen)
        return;
      gen.stopped = true;
      let cancelled = 0;
      for (const job of chatJobs(gen.chatId).values()) {
        if (job.generationId === gen.generationId && job.state !== "done" && job.state !== "failed" && job.state !== "cancelled") {
          cancelJob(job, "generation stopped");
          cancelled += 1;
        }
      }
      if (cancelled)
        info(`Generation stopped: cancelled ${cancelled} unfinished illustration(s).`);
      const partial = str2(p.content) || gen.buffer;
      await new Promise((resolve) => setTimeout(resolve, STOP_FINALIZE_DELAY_MS));
      if (gen.messageId || disposed)
        return;
      try {
        const messages = await loadMessages(host, gen.chatId);
        const last = [...messages].reverse().find((m) => m.role === "assistant" && !m.isUser);
        if (!last)
          return;
        const head = partial.slice(0, 200);
        const looksLikeIt = head && last.content.includes(head.slice(0, 60)) || findImageTags(last.content).some((t) => gen.seenTags.has(t.key)) || /<inlay-char/i.test(last.content);
        if (looksLikeIt)
          await finalize(gen, last.id);
      } catch (error) {
        warn(`Could not clean up the stopped reply: ${errorText(error)}`);
      }
    },
    async onMessageSwiped(payload) {
      const p = rec2(payload);
      const chatId = str2(p.chatId);
      const message = rec2(p.message);
      const messageId = str2(message.id);
      const action = str2(p.action);
      if (!chatId || !messageId)
        return;
      if (action !== "navigated" && action !== "added" && action !== "deleted")
        return;
      const previous = typeof p.previousSwipeId === "number" ? p.previousSwipeId : null;
      const affected = action === "deleted" ? typeof p.swipeId === "number" ? p.swipeId : null : previous;
      const cancelled = cancelForMessage(chatId, messageId, (job) => affected === null || job.swipeId === affected || job.swipeId === null);
      if (!cancelled.length)
        return;
      info(`Swiped: cancelled ${cancelled.length} unfinished illustration(s).`);
      if (action !== "deleted" && affected !== null) {
        const keys = new Set(cancelled.map((j) => j.key));
        await patchMessage(chatId, messageId, affected, (content) => removeImageTags(content, keys));
      }
    },
    onMessageDeleted(payload) {
      const p = rec2(payload);
      const chatId = str2(p.chatId) || str2(rec2(p.message).chat_id);
      const messageId = str2(p.messageId) || str2(rec2(p.message).id) || str2(p.id);
      if (!chatId || !messageId)
        return;
      cancelForMessage(chatId, messageId);
    },
    renderContent({ chatId, content, isUser }) {
      if (isUser || !settings().enabled)
        return null;
      if (!/\{\[|<inlay-char/i.test(content) && !/[{<][^{<]{0,11}$/u.test(content))
        return null;
      const map = jobsByChat.get(chatId);
      const streaming = [...gens.values()].some((g) => g.chatId === chatId && !g.ended && !g.stopped);
      const overCap = new Set;
      for (const g of gens.values())
        if (g.chatId === chatId)
          for (const k of g.overCap)
            overCap.add(k);
      let out = stripProfiles(content);
      out = mapImageTags(out, (tag) => {
        if (overCap.has(tag.key))
          return "";
        const job = map?.get(tag.key);
        const w = job?.width ?? settings().width;
        const h = job?.height ?? settings().height;
        if (!job)
          return renderPlaceholder(streaming ? "queued" : "missing", tag.names, "", w, h);
        if (job.state === "done" && job.result) {
          return renderStreamImage({ tag: tag.raw, imageId: job.result.imageId, url: job.result.url, width: job.result.width, height: job.result.height, prompt: job.prompt });
        }
        if (job.state === "failed")
          return renderPlaceholder("failed", tag.names, job.error, w, h);
        if (job.state === "cancelled")
          return "";
        return renderPlaceholder(job.state === "review" ? "review" : job.state === "rendering" ? "rendering" : "queued", tag.names, "", w, h);
      });
      if (streaming)
        out = hideIncomplete(out);
      return out === content ? null : out;
    },
    async intercept(messages, context) {
      const fs = await fork2.settings.get();
      const s = fs.streaming;
      const active = s.enabled && context.generationType !== "impersonate";
      const keepTags = active && s.keepTagsInHistory;
      const edit = (text2) => {
        let t = restoreStreamBlocks(text2, keepTags);
        t = stripProfiles(t);
        if (!keepTags)
          t = removeImageTags(t);
        return t;
      };
      let out = messages.map((m) => mapMessageText(m, edit));
      const hasPlaceholder = out.some((m) => messageText(m).includes(STREAM_PLACEHOLDER));
      if (!active)
        return hasPlaceholder ? out.map((m) => mapMessageText(m, (t) => t.split(STREAM_PLACEHOLDER).join(""))) : out;
      let profiles = [];
      try {
        profiles = await fork2.profiles.load((await scopeFor(context.chatId)).key);
      } catch (error) {
        warn(`Profiles unavailable for the instruction: ${errorText(error)}`);
      }
      const instruction = renderInstruction(s, profiles, await userNameFor(context.chatId));
      if (hasPlaceholder)
        return out.map((m) => mapMessageText(m, (t) => t.split(STREAM_PLACEHOLDER).join(instruction)));
      if (s.injection === "placeholder-only")
        return out;
      if (s.injection === "system-start") {
        const idx = out.findIndex((m) => m.role === "system");
        if (idx >= 0)
          return out.map((m, i) => i === idx ? mapLastText(m, (t) => `${t}

${instruction}`) : m);
        return [{ role: "system", content: instruction }, ...out];
      }
      const leading = out.findIndex((m) => m.role !== "system");
      const at = Math.max(leading < 0 ? out.length : leading, out.length - s.depth);
      out = [...out.slice(0, at), { role: "system", content: instruction }, ...out.slice(at)];
      return out;
    },
    async reroll({ chatId, messageId, index }) {
      const view = (await loadMessages(host, chatId)).find((m) => m.id === messageId);
      if (!view)
        throw new Error("The message no longer exists.");
      const item = streamItems(view.content)[index];
      if (!item)
        throw new Error("That illustration is no longer in the message.");
      const tag = findImageTags(item.tag)[0];
      if (!tag)
        throw new Error("The illustration has no tag to render again.");
      const gen = newGen(`reroll-${Date.now().toString(36)}-${index}`, chatId, "reroll", messageId);
      gen.ended = true;
      gen.messageId = messageId;
      gen.swipeId = view.swipeId;
      startJob(gen, tag, index);
    },
    async instructionPreview(chatId) {
      const scope = await scopeFor(chatId);
      const profiles = await fork2.profiles.load(scope.key);
      const s = (await fork2.settings.get()).streaming;
      return { text: renderInstruction(s, profiles, await userNameFor(chatId)), scopeKey: scope.key, enabled: s.enabled };
    },
    scopeFor,
    dispose() {
      disposed = true;
      for (const map of jobsByChat.values())
        for (const job of map.values())
          cancelJob(job, "extension stopped");
      jobsByChat.clear();
      gens.clear();
    }
  };
  return controller;
}
function messageText(message) {
  if (typeof message.content === "string")
    return message.content;
  if (!Array.isArray(message.content))
    return "";
  return message.content.map((p) => p && p.type === "text" && typeof p.text === "string" ? p.text : "").join(`
`);
}
function mapMessageText(message, edit) {
  if (typeof message.content === "string") {
    const content2 = edit(message.content);
    return content2 === message.content ? message : { ...message, content: content2 };
  }
  if (!Array.isArray(message.content))
    return message;
  let changed = false;
  const content = message.content.map((part) => {
    if (!part || part.type !== "text" || typeof part.text !== "string")
      return part;
    const text2 = edit(part.text);
    if (text2 === part.text)
      return part;
    changed = true;
    return { ...part, text: text2 };
  });
  return changed ? { ...message, content } : message;
}
function mapLastText(message, edit) {
  if (typeof message.content === "string")
    return { ...message, content: edit(message.content) };
  if (!Array.isArray(message.content))
    return message;
  const last = message.content.map((p, i) => p && p.type === "text" ? i : -1).filter((i) => i >= 0).pop();
  if (last === undefined)
    return { ...message, content: [...message.content, { type: "text", text: edit("") }] };
  return { ...message, content: message.content.map((p, i) => i === last ? { ...p, text: edit(String(p.text ?? "")) } : p) };
}

// src/backend/fork/index.ts
function createForkModule(services) {
  if (!services.fork)
    throw new Error("Fork services are missing.");
  const streaming = createStreamingController(services);
  return { fork: { streaming, dispose: () => streaming.dispose() } };
}
function forkOf(ctx) {
  const fork2 = ctx.fork;
  if (!fork2)
    fail("unsupported", "The fork services are not available.");
  return fork2;
}
function streamingOf(ctx) {
  const mod = ctx.modules.fork;
  if (!mod)
    fail("unsupported", "Streaming mode is not available.");
  return mod.streaming;
}
function need(value, name) {
  if (typeof value !== "string" || !value.trim())
    fail("bad-request", `${name} is required.`);
  return value.trim();
}
var OK = { ok: true };
var forkHandlers = {
  "fork.settings.get": async (_params, ctx) => ({ settings: await forkOf(ctx).settings.get() }),
  "fork.settings.set": async (params, ctx) => {
    const settings = await forkOf(ctx).settings.set(params.settings);
    if (settings.streaming.enabled)
      ensureRenderHook();
    return { settings };
  },
  "fork.inspector.list": (_params, ctx) => ({ entries: forkOf(ctx).inspector.list() }),
  "fork.inspector.clear": (_params, ctx) => {
    forkOf(ctx).inspector.clear();
    return OK;
  },
  "fork.review.list": (_params, ctx) => ({ reviews: forkOf(ctx).review.list() }),
  "fork.review.resolve": (params, ctx) => ({ ok: forkOf(ctx).review.resolve({ ...params, reviewId: need(params.reviewId, "reviewId") }) }),
  "fork.profiles.get": async (params, ctx) => {
    const scope = await streamingOf(ctx).scopeFor(params.chatId || undefined);
    return { key: scope.key, label: scope.label, profiles: await forkOf(ctx).profiles.load(scope.key) };
  },
  "fork.profiles.save": async (params, ctx) => {
    const key = need(params.key, "key");
    if (!/^[A-Za-z0-9_.-]{1,120}$/u.test(key))
      fail("bad-request", "Invalid profile scope.");
    return { profiles: await forkOf(ctx).profiles.save(key, params.profiles) };
  },
  "fork.stream.preview": (params, ctx) => streamingOf(ctx).instructionPreview(params.chatId || undefined),
  "fork.stream.reroll": async (params, ctx) => {
    await streamingOf(ctx).reroll({ chatId: need(params.chatId, "chatId"), messageId: need(params.messageId, "messageId"), index: Math.max(0, Math.floor(Number(params.index) || 0)) });
    return OK;
  }
};

// src/backend/rpc/handlers/index.ts
var HANDLER_GROUPS = Object.freeze({
  core: coreHandlers,
  fork: forkHandlers
});
function allHandlers() {
  return { ...coreHandlers, ...forkHandlers };
}

// src/backend/services/events.ts
function createEventBus(host, userId) {
  let seq = 0;
  return {
    get lastSeq() {
      return seq;
    },
    emit(event, payload) {
      seq += 1;
      try {
        host.sendToFrontend(createEvent(event, payload, seq), userId);
      } catch {}
    }
  };
}

// src/backend/services/images.ts
var IMAGE_RETRY_DELAY_MS = 100;
var LOCKED_RETRY_STEP_MS = 2000;
var LOCKED_RETRY_MAX_MS = 1e4;
var LOCKED_WAIT_BUDGET_MS = 120000;
var ABANDONED_REQUEST_HOLD_MS = 60000;
var NOVELAI_REQUEST_TIMEOUT_MS = 120000;
var PROMPT_ONLY_PLACEHOLDER = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mN4+P//fwAJeAPm7ip/RgAAAABJRU5ErkJggg==";
function imageRequestTimeoutMs(provider, config2) {
  if (provider === "comfy-ui")
    return clampInt2(config2.runtime.comfyuiCompletionTimeoutMs, 1000, 3600000, 600000);
  return provider === "novelai" ? NOVELAI_REQUEST_TIMEOUT_MS : 0;
}
var NOVELAI_SKIP_CFG_ABOVE_SIGMA = 59.04722600415217;
var NOVELAI_SAMPLER_IDS = Object.freeze(["k_euler_ancestral", "k_euler", "k_dpmpp_2m", "k_dpmpp_2m_sde", "k_dpmpp_2s_ancestral", "k_dpmpp_sde", "ddim_v3"]);
function samplerCandidateFrom(value) {
  if (typeof value === "string")
    return value.trim() || undefined;
  const record2 = asRecord2(value);
  for (const key of ["id", "value", "sampler", "sampler_name", "name", "slug"]) {
    const found = record2[key];
    if (typeof found === "string" && found.trim())
      return found.trim();
  }
  return;
}
function normalizeNovelAiSampler(candidate) {
  const raw = samplerCandidateFrom(candidate);
  if (!raw)
    return;
  const clean = raw.trim().toLowerCase();
  if (clean === "euler")
    return "k_euler";
  if (clean === "euler_ancestral" || clean === "euler a" || clean === "euler_a" || clean === "euler ancestral")
    return "k_euler_ancestral";
  if (clean === "dpmpp_2m" || clean === "dpm_2m" || clean === "dpm++ 2m")
    return "k_dpmpp_2m";
  if (clean === "dpmpp_2m_sde" || clean === "dpm_2m_sde" || clean === "dpm++ 2m sde")
    return "k_dpmpp_2m_sde";
  if (clean === "dpmpp_2s_ancestral" || clean === "dpm_2s_ancestral" || clean === "dpm++ 2s ancestral")
    return "k_dpmpp_2s_ancestral";
  if (clean === "dpmpp_sde" || clean === "dpm++ sde")
    return "k_dpmpp_sde";
  if (clean === "ddim" || clean === "ddim_v3")
    return "ddim_v3";
  if (NOVELAI_SAMPLER_IDS.includes(clean))
    return clean;
  if (clean.startsWith("k_"))
    return clean;
  return;
}
function randomSeed() {
  const buf = new Uint32Array(1);
  globalThis.crypto.getRandomValues(buf);
  return buf[0];
}
function parseSeed(value) {
  const s = typeof value === "number" ? Number.isSafeInteger(value) ? String(value) : "" : str(value);
  if (!/^\d+$/.test(s))
    return null;
  const n = Number(s);
  return Number.isSafeInteger(n) && n >= 0 && n <= 4294967295 ? n : null;
}
function readComfyConfig(metadata, workflowId) {
  const record2 = asRecord2(metadata);
  const library = asArray2(record2.comfyui_workflows);
  const selected = str(workflowId) || str(record2.comfyui_active_workflow_id);
  const comfy = (selected ? library.find((entry) => str(entry?.id) === selected)?.config : undefined) ?? record2.comfyui;
  const config2 = asRecord2(comfy);
  const workflow = config2.workflow_api_json || config2.workflow_json;
  if (!workflow || typeof workflow !== "object" || !Array.isArray(config2.field_mappings))
    return null;
  return config2;
}
function comfyWorkflowMaps(metadata, workflowId, field) {
  return readComfyConfig(metadata, workflowId)?.field_mappings?.some((m) => m.mappedAs === field) === true;
}
function clampInt2(value, min, max, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
}
function clampNum(value, min, max, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}
function deepMerge(target, source) {
  if (source === undefined)
    return target;
  if (source === null || typeof source !== "object" || Array.isArray(source))
    return source;
  if (!target || typeof target !== "object" || Array.isArray(target))
    return source;
  const out = { ...target };
  for (const [key, value] of Object.entries(source)) {
    if (key === "__proto__" || key === "constructor" || key === "prototype")
      continue;
    out[key] = deepMerge(out[key], value);
  }
  return out;
}
function parseOverride(value) {
  if (value && typeof value === "object" && !Array.isArray(value))
    return value;
  if (typeof value !== "string" || !value.trim())
    return {};
  try {
    return asRecord2(JSON.parse(value));
  } catch {
    return {};
  }
}
var NOVELAI_MEDIUM_STEPS = 14;
var NOVELAI_MEDIUM_SAMPLER = "k_euler_ancestral";
function buildNovelAIParameters(request, config2, target, connectionDefaults = {}, seedSource = randomSeed) {
  const nai = config2.novelai;
  const o = request.novelai ?? {};
  const notes = [];
  const width = clampInt2(request.width, 64, 2048, 832);
  const height = clampInt2(request.height, 64, 2048, 1216);
  const seed = parseSeed(request.seed) ?? seedSource();
  const effort = normalizeNovelAIEffort(o.effort ?? nai.effort);
  const medium = isNovelAIMedium({ naiModel: target.model, effort });
  const steps = medium ? NOVELAI_MEDIUM_STEPS : clampInt2(o.steps ?? nai.steps, 1, 50, 28);
  const scale = Number.isFinite(Number(o.scale ?? nai.scale)) ? Number(o.scale ?? nai.scale) || 6 : 6;
  const cfgRescale = clampNum(o.cfgRescale ?? nai.cfgRescale, 0, 1, 0.5);
  const samplingOptions = novelAISamplingOptions(target.model);
  const sampler = medium ? NOVELAI_MEDIUM_SAMPLER : [o.sampler, nai.sampler].map(normalizeNovelAiSampler).find((value) => samplingOptions.samplers.some((s) => s.value === value)) ?? "k_euler_ancestral";
  const noiseSchedule = [o.noiseSchedule, nai.noiseSchedule].find((value) => samplingOptions.noiseSchedules.some((s) => s === value)) ?? "karras";
  const qualityToggle = (o.qualityToggle ?? nai.qualityToggle) !== false;
  const useOrder = (o.useOrder ?? nai.useOrder) !== false;
  const useCoords = o.useCoords === true;
  const negative = medium ? "" : String(request.negativePrompt ?? "").trim();
  const prompt = String(request.prompt ?? "").trim();
  const structured = /^nai-diffusion-(?:4|5)(?:-|$)/.test(target.model);
  const is45 = /^nai-diffusion-4-5/.test(target.model);
  const characters = (o.characters ?? []).map((c) => ({ prompt: String(c.prompt ?? "").trim(), uc: medium ? "" : String(c.negativePrompt ?? "").trim(), center: c.center && Number.isFinite(c.center.x) && Number.isFinite(c.center.y) ? { x: c.center.x, y: c.center.y } : { x: 0, y: 0 } })).filter((c) => c.prompt || c.uc);
  const parameters = {
    ...config2.image.parameters,
    resolution: `${width}x${height}`,
    sampler,
    steps,
    guidance: scale,
    seed,
    negativePrompt: negative
  };
  for (const key of ["workflow", "workflowFormat", "preserveImportedWorkflow", "workflow_id", "resolvedSourceImages", "denoise", "comfyui_field_values"])
    delete parameters[key];
  if (characters.length)
    parameters.characterTags = characters.map((c) => ({ tags: c.prompt }));
  const refs = o.characterReferences ?? [];
  let directorRefs = false;
  if (refs.length) {
    if (!is45 || target.isNovelAIV5)
      notes.push(`Character reference skipped: ${target.model} has no director reference.`);
    else {
      parameters.resolvedReferenceImages = refs.map((r) => ({ data: r.data.replace(/^data:[^;,]+;base64,/, ""), strength: clampNum(r.strength, 0, 1, 0.6), infoExtracted: 1, refType: r.type || "character" }));
      parameters.referenceFidelity = clampNum(refs[0].fidelity, 0, 1, 1);
      directorRefs = true;
    }
  }
  const inner = {
    negative_prompt: negative,
    params_version: target.isNovelAIV5 ? 4 : 3,
    qualityToggle,
    noise_schedule: noiseSchedule,
    cfg_rescale: cfgRescale,
    add_original_image: false,
    extra_noise_seed: seedSource(),
    use_coords: false
  };
  if (structured) {
    const charCaptions = characters.map((c) => ({ char_caption: c.prompt, centers: [c.center] }));
    inner.characterPrompts = characters.map((c) => ({ prompt: c.prompt, uc: c.uc, center: c.center, enabled: true }));
    inner.v4_prompt = { caption: { base_caption: prompt, char_captions: charCaptions }, use_coords: useCoords && characters.length > 0, use_order: useOrder };
    inner.v4_negative_prompt = { caption: { base_caption: negative, char_captions: characters.map((c) => ({ char_caption: c.uc, centers: [c.center] })) }, legacy_uc: false };
  }
  inner.skip_cfg_above_sigma = is45 && qualityToggle && !directorRefs ? NOVELAI_SKIP_CFG_ABOVE_SIGMA : null;
  if (medium) {
    delete inner.cfg_rescale;
    delete inner.qualityToggle;
    delete inner.skip_cfg_above_sigma;
    Object.assign(inner, {
      params_version: 4,
      negative_prompt: "",
      ucPresetId: "heavy",
      qualityPresetId: "standard",
      tag_hint_qt: 1,
      tag_hint_uc_preset: 2,
      normalize_reference_strength_multiple: true,
      straight_alpha: true,
      image_format: "png",
      inpaintImg2ImgStrength: 1
    });
  }
  let override = { parameters: inner };
  if (o.imageToImage) {
    override.action = "img2img";
    inner.image = o.imageToImage.data.replace(/^data:[^;,]+;base64,/, "");
    inner.strength = clampNum(o.imageToImage.strength, 0.4, 1, 0.4);
    inner.noise = clampNum(o.imageToImage.noise, 0, 1, 0);
  }
  if (o.rawOverride)
    override = deepMerge(override, o.rawOverride);
  const base = deepMerge(parseOverride(connectionDefaults.rawRequestOverride), parseOverride(config2.image.parameters.rawRequestOverride));
  parameters.rawRequestOverride = JSON.stringify(deepMerge(base, override));
  const sampling = { model: medium ? NOVELAI_V5_MEDIUM_MODEL : target.model, effort: medium ? "medium" : "high", steps, sampler, scale, cfgRescale, noiseSchedule };
  return { parameters, seed, width, height, notes, sampling, ...medium ? { model: NOVELAI_V5_MEDIUM_MODEL } : {} };
}
function buildComfyParameters(request, config2, target, connectionMetadata, seedSource = randomSeed) {
  const width = clampInt2(request.width, 64, 4096, 832);
  const height = clampInt2(request.height, 64, 4096, 1216);
  const seed = parseSeed(request.seed) ?? seedSource();
  const workflowId = str(request.comfy?.workflowId) || target.comfyuiWorkflowId;
  const parameters = { ...config2.image.parameters, width, height, seed, negativePrompt: String(request.negativePrompt ?? "") };
  delete parameters.rawRequestOverride;
  if (workflowId)
    parameters.workflow_id = workflowId;
  const source = request.comfy?.sourceImage;
  if (source) {
    if (!comfyWorkflowMaps(connectionMetadata, workflowId, "init_image")) {
      fail("unsupported", "Reference images need a ComfyUI workflow with an init_image mapping.", { detailCode: "COMFYUI_INIT_IMAGE_UNMAPPED" });
    }
    const denoise = clampNum(request.comfy?.denoise, 0, 1, 0.6);
    parameters.resolvedSourceImages = [{ data: source.data.replace(/^data:[^;,]+;base64,/, ""), mimeType: source.mimeType }];
    parameters.resolvedReferenceImages = [];
    parameters.denoise = denoise;
    parameters.comfyui_field_values = { ...asRecord2(parameters.comfyui_field_values), denoise };
  }
  return { parameters, seed, width, height, notes: [] };
}
function isRetryableImageError(error) {
  if (isAbortLike(error))
    return false;
  const r = asRecord2(error);
  if (r.retryable === false)
    return false;
  if (r.retryable === true)
    return true;
  if (error instanceof RpcFailure)
    return error.error.retryable === true;
  if (error instanceof TypeError)
    return true;
  const message = errorMessage(error);
  const status = Number(r.status) || Number(/\((\d{3})\)|\bHTTP\s*(\d{3})\b/i.exec(message)?.slice(1).find(Boolean));
  if (status === 408 || status === 425 || status === 429 || status >= 500)
    return true;
  return /concurrent generation is locked|timed? ?out|fetch failed|network error|econnreset|socket hang up|terminated|temporarily unavailable/i.test(message);
}
function isConcurrentLockError(error) {
  return /concurrent generation is locked/i.test(errorMessage(error));
}
function stripBase64ForRecord(value) {
  if (typeof value === "string") {
    if (value.length > 2000 && /^[A-Za-z0-9+/=\s]+$/.test(value.slice(0, 200)))
      return `[base64 ${value.length} chars]`;
    if (value.startsWith("{") && value.length > 2000) {
      try {
        return JSON.stringify(stripBase64ForRecord(JSON.parse(value)));
      } catch {
        return value;
      }
    }
    return value;
  }
  if (Array.isArray(value))
    return value.map(stripBase64ForRecord);
  if (value && typeof value === "object")
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, stripBase64ForRecord(v)]));
  return value;
}
function mimeOfDataUrl(dataUrl) {
  const m = typeof dataUrl === "string" ? /^data:([^;,]+);base64,(.*)$/s.exec(dataUrl) : null;
  return m ? { mimeType: m[1], data: m[2] } : null;
}

class GapQueue {
  now;
  wait;
  tail = Promise.resolve();
  held = Promise.resolve();
  lastFinishedAt = 0;
  depth = 0;
  constructor(now, wait) {
    this.now = now;
    this.wait = wait;
  }
  holdUntil(work, capMs) {
    const settled = work.then(() => {
      return;
    }, () => {
      return;
    });
    const cap = this.wait(capMs).catch(() => {
      return;
    });
    this.held = Promise.all([this.held, Promise.race([settled, cap])]).then(() => {
      this.lastFinishedAt = this.now();
    });
  }
  whenFree(signal) {
    return raceAbort(this.held, signal);
  }
  async run(gapMs, task, signal, onQueue) {
    this.depth += 1;
    const position = this.depth;
    const previous = this.tail;
    let release;
    this.tail = new Promise((resolve) => release = resolve);
    let ran = false;
    try {
      if (position > 1)
        onQueue?.(position - 1, this.depth);
      await raceAbort(previous, signal);
      await this.whenFree(signal);
      const gap = Math.max(0, Math.min(30000, gapMs()) - (this.now() - this.lastFinishedAt));
      if (this.lastFinishedAt && gap > 0)
        await this.wait(gap, signal);
      ran = true;
      return await task();
    } finally {
      if (ran)
        this.lastFinishedAt = this.now();
      this.depth -= 1;
      previous.then(release, release);
    }
  }
}
function createImageService(deps) {
  const { host, userId } = deps;
  const now = deps.now ?? Date.now;
  const wait = deps.sleep ?? sleep;
  const seedSource = deps.seedSource ?? randomSeed;
  const cache = new TtlCache(5000, 32, now);
  const queues = new Map;
  const log = (level, message, details) => deps.log?.append(level, "image", message, details);
  function toInfo(dto) {
    const r = asRecord2(dto);
    const defaults = r.default_parameters;
    return {
      id: str(r.id),
      name: str(r.name),
      provider: str(r.provider),
      model: str(r.model),
      isDefault: r.is_default === true,
      defaultParameters: asRecord2(defaults),
      defaultParametersReadable: !!defaults && typeof defaults === "object" && !Array.isArray(defaults),
      metadata: asRecord2(r.metadata)
    };
  }
  async function connection(connectionId) {
    const key = connectionId || "\x00default";
    const hit = cache.get(key);
    if (hit)
      return hit;
    let info = null;
    try {
      if (connectionId) {
        const dto = await host.imageGen.getConnection(connectionId, userId);
        info = dto ? toInfo(dto) : null;
      } else {
        const list = asArray2(await host.imageGen.listConnections(userId)).map(toInfo);
        info = list.find((c) => c.isDefault) ?? list[0] ?? null;
      }
    } catch (error) {
      throw new RpcFailure({ code: "provider-error", message: `Could not read the image connection: ${errorMessage(error)}`, retryable: true });
    }
    if (!info || !info.id) {
      fail("bad-request", connectionId ? "The selected image connection no longer exists. Select another one in the image model settings." : "No image generation connection is configured. Add one in Lumiverse and select it in the image model settings.", { detailCode: "IMAGE_CONNECTION_MISSING" });
    }
    return cache.set(key, info);
  }
  function targetOf(config2, info, modelOverride) {
    const generationProvider = generationProviderFromLumiverse(info.provider);
    if (!generationProvider)
      fail("unsupported", `The image connection "${info.name || info.id}" uses the ${info.provider || "unknown"} provider, which is not supported. Select a NovelAI or ComfyUI connection in the image model settings.`, {
        messageKo: "지원하지 않는 이미지 연결입니다. 이미지 모델 설정에서 NovelAI 또는 ComfyUI 연결을 선택하세요.",
        detailCode: "IMAGE_PROVIDER_UNSUPPORTED",
        retryable: false
      });
    const model = str(modelOverride) || config2.image.model || info.model;
    return {
      connectionId: info.id,
      connectionName: info.name,
      lumiverseProvider: info.provider,
      generationProvider,
      promptCodec: promptCodecForProvider(generationProvider),
      model,
      isNovelAIV5: generationProvider === "novelai" && isNovelAIV5Model(model),
      comfyuiWorkflowId: config2.image.comfyuiWorkflowId,
      connectionDefaultsReadable: info.defaultParametersReadable
    };
  }
  function queueFor(kind) {
    let q = queues.get(kind);
    if (!q)
      queues.set(kind, q = new GapQueue(now, wait));
    return q;
  }
  const service = {
    async resolveTarget(overrides = {}) {
      const config2 = await deps.loadConfig();
      const info = await connection(str(overrides.connectionId) || config2.image.connectionId);
      return targetOf(config2, info, overrides.model);
    },
    async generate(request, options = {}) {
      const { signal, onProgress } = options;
      if (signal?.aborted)
        throw abortError(signal.reason);
      const config2 = normalizeConfig(await deps.loadConfig());
      const info = await connection(str(request.connectionId) || config2.image.connectionId);
      const target = targetOf(config2, info, request.model);
      const prompt = String(request.prompt ?? "").trim();
      if (!prompt)
        fail("bad-request", "The image prompt is empty.", { detailCode: "IMAGE_PROMPT_EMPTY" });
      const built = target.generationProvider === "novelai" ? buildNovelAIParameters(request, config2, target, info.defaultParameters, seedSource) : buildComfyParameters(request, config2, target, info.metadata, seedSource);
      for (const note of built.notes)
        log("info", note);
      const input = {
        connection_id: target.connectionId,
        prompt,
        negativePrompt: built.sampling?.effort === "medium" ? "" : String(request.negativePrompt ?? ""),
        model: built.model ?? target.model,
        parameters: built.parameters,
        includeDataUrl: request.includeData === true,
        ...request.ownerCharacterId ? { owner_character_id: request.ownerCharacterId } : {},
        ...request.ownerChatId ? { owner_chat_id: request.ownerChatId } : {},
        ...userId ? { userId } : {}
      };
      const retries = request.retries !== undefined ? clampInt2(request.retries, 0, 10, 0) : clampInt2(config2.runtime.generationAutoRetryCount, 0, 10, 5);
      const gapMs = () => clampInt2(config2.runtime.novelaiParallelIntervalSec, 0, 30, 0) * 1000;
      const timeoutMs = imageRequestTimeoutMs(target.generationProvider, config2);
      const shared = queueFor(target.generationProvider);
      const queue = request.queue === false ? null : shared;
      const callOnce = async () => {
        if (config2.runtime.devPromptOnly) {
          const stored = asRecord2(await host.images.uploadFromDataUrl(PROMPT_ONLY_PLACEHOLDER, "inlay-prompt-only.png", userId));
          return { imageId: str(stored.id), provider: "prompt-only", model: target.model };
        }
        await shared.whenFree(signal);
        const pending = host.imageGen.generate(input);
        let abandoned = false;
        let settled = false;
        pending.then((late) => {
          settled = true;
          const id = str(asRecord2(late).imageId);
          if (abandoned && id)
            host.images.delete(id, userId).catch(() => {
              return;
            });
        }, () => {
          settled = true;
        });
        try {
          let race = raceAbort(pending, signal);
          if (timeoutMs) {
            let timer;
            race = Promise.race([
              race,
              new Promise((_, reject) => {
                timer = setTimeout(() => reject(new RpcFailure({ code: "timeout", message: `Image generation timed out after ${Math.round(timeoutMs / 1000)} s.`, retryable: true, detailCode: "REQUEST_TIMEOUT" })), timeoutMs);
              })
            ]).finally(() => clearTimeout(timer));
          }
          return asRecord2(await race);
        } catch (error) {
          abandoned = true;
          if (!settled && target.generationProvider === "novelai")
            shared.holdUntil(pending, ABANDONED_REQUEST_HOLD_MS);
          throw error;
        }
      };
      const attemptLoop = async () => {
        let lockWaits = 0;
        let lockWaitedMs = 0;
        for (let attempt = 1;; attempt += 1) {
          if (signal?.aborted)
            throw abortError(signal.reason);
          onProgress?.({ label: attempt === 1 ? "Generating image" : `Generating image (retry ${attempt - 1}/${retries})`, labelKo: "이미지 생성 중", ...attempt > 1 ? { retry: { attempt: attempt - 1, total: retries }, retryCount: `${attempt - 1}/${retries}` } : {} });
          try {
            const result2 = await callOnce();
            if (!str(result2.imageId) && !str(result2.imageDataUrl))
              throw new RpcFailure({ code: "provider-error", message: "The image provider returned no image.", retryable: true, detailCode: "IMAGE_EMPTY_RESULT" });
            return { result: result2, attempts: attempt };
          } catch (error) {
            if (isAbortLike(error) || signal?.aborted)
              throw abortError(signal?.reason);
            if (isConcurrentLockError(error) && lockWaitedMs < LOCKED_WAIT_BUDGET_MS) {
              lockWaits += 1;
              const delay2 = Math.min(LOCKED_RETRY_MAX_MS, LOCKED_RETRY_STEP_MS * lockWaits, LOCKED_WAIT_BUDGET_MS - lockWaitedMs);
              lockWaitedMs += delay2;
              log("warn", `NovelAI is busy with another image on this account; trying again in ${delay2 / 1000} s (${lockWaitedMs / 1000} of ${LOCKED_WAIT_BUDGET_MS / 1000} s).`);
              onProgress?.({ label: "NovelAI is busy with another image, waiting", labelKo: "NovelAI가 다른 이미지를 생성 중이라 대기 중" });
              await wait(delay2, signal);
              attempt -= 1;
              continue;
            }
            if (attempt > retries || !isRetryableImageError(error)) {
              const base = toRpcError(error);
              const rpc2 = retries > 0 && attempt > retries ? { code: base.code === "internal" ? "provider-error" : base.code, message: `Image generation failed after ${attempt} attempts: ${base.message}`, detailCode: "IMAGE_REQUEST_RETRY_EXHAUSTED", retryable: false, details: { cause: base } } : { ...base, code: base.code === "internal" ? "provider-error" : base.code, retryable: base.retryable ?? isRetryableImageError(error) };
              log("error", `Image generation failed (${target.lumiverseProvider}/${target.model}).`, rpc2);
              throw new RpcFailure(rpc2, { cause: error });
            }
            const locked = isConcurrentLockError(error);
            const delay = locked ? Math.min(LOCKED_RETRY_MAX_MS, LOCKED_RETRY_STEP_MS * attempt) : IMAGE_RETRY_DELAY_MS;
            log("warn", `Image generation retry ${attempt}/${retries}: ${errorMessage(error)}${locked ? ` (next try in ${delay / 1000} s)` : ""}`);
            if (locked)
              onProgress?.({ label: "NovelAI is busy with another image, waiting", labelKo: "NovelAI가 다른 이미지를 생성 중이라 대기 중", retry: { attempt, total: retries }, retryCount: `${attempt}/${retries}` });
            await wait(delay, signal);
          }
        }
      };
      const { result, attempts } = !queue ? await attemptLoop() : await queue.run(gapMs, attemptLoop, signal, (position, depth) => onProgress?.({ label: "Waiting for the image queue", labelKo: "이미지 생성 대기 중", queue: { position, depth } }));
      const imageId = str(result.imageId);
      const data = mimeOfDataUrl(result.imageDataUrl);
      const out = {
        imageId,
        url: str(result.imageUrl) || (imageId ? `/api/v1/image-gen/results/${imageId}` : ""),
        width: built.width,
        height: built.height,
        seed: built.seed === null ? "" : String(built.seed),
        provider: target.generationProvider,
        lumiverseProvider: str(result.provider) || target.lumiverseProvider,
        model: str(result.model) || target.model,
        mimeType: data?.mimeType ?? "image/png",
        sentParameters: stripBase64ForRecord(built.parameters),
        ...built.sampling ? { sampling: built.sampling } : {},
        attempts
      };
      if (request.includeData && data)
        out.dataBase64 = data.data;
      return out;
    },
    async deleteImages(imageIds) {
      const out = [];
      for (const imageId of imageIds) {
        if (!str(imageId))
          continue;
        try {
          out.push({ imageId, status: await host.images.delete(imageId, userId) ? "removed" : "unknown" });
        } catch (error) {
          log("warn", `Could not delete image ${imageId}.`, errorMessage(error));
          out.push({ imageId, status: "failed" });
        }
      }
      return out;
    },
    async listConnections() {
      try {
        return asArray2(await host.imageGen.listConnections(userId)).map(toInfo).map((c) => {
          const generationProvider = generationProviderFromLumiverse(c.provider);
          return { id: c.id, name: c.name, provider: c.provider, model: c.model, isDefault: c.isDefault, generationProvider, promptCodec: generationProvider ? promptCodecForProvider(generationProvider) : null };
        });
      } catch (error) {
        throw new RpcFailure({ code: "provider-error", message: `Could not list image connections: ${errorMessage(error)}` });
      }
    },
    async listModels(connectionId) {
      const info = await connection(str(connectionId));
      try {
        const list = asArray2(await host.imageGen.getModels(info.id, userId));
        const models = list.map((m) => ({ id: str(m.id), label: str(m.label) || str(m.id) })).filter((m) => m.id);
        if (info.model && !models.some((m) => m.id === info.model))
          models.unshift({ id: info.model, label: info.model });
        return models;
      } catch (error) {
        throw new RpcFailure({ code: "provider-error", message: `Could not list models: ${errorMessage(error)}`, retryable: true });
      }
    },
    async testConnection(connectionId) {
      const started = now();
      try {
        const config2 = await deps.loadConfig();
        cache.clear();
        const info = await connection(str(connectionId) || config2.image.connectionId);
        await host.imageGen.getModels(info.id, userId);
        return { ok: true, latencyMs: now() - started };
      } catch (error) {
        return { ok: false, latencyMs: now() - started, error: toRpcError(error) };
      }
    }
  };
  return service;
}

// src/backend/services/run-log.ts
var RUN_LOG_LIMIT = 250;
var MAX_LOG_STRING_LENGTH = 4000;
function brandLogMessage(message) {
  return message.replace(/^\[Asset Maid(?: React)?\]\s*/u, "[Inlay] ");
}
function redactSensitive(text2) {
  let s = text2.replace(/((?:authorization)\s*[:=]\s*(?:bearer|basic)\s+)[^\s,}]+/gi, "$1[redacted]");
  s = s.replace(/([?&](?:key|api[_-]?key|access[_-]?token|token|secret)=)[^&#\s]+/gi, "$1[redacted]");
  s = s.replace(/("?(?:api[_-]?key|authorization|private[_-]?key|access[_-]?token|token|secret)"?\s*[:=]\s*)("[^"]*"|'[^']*'|[^&#\s,}]+)/gi, (m, p1, p2) => {
    const clean = p2.toLowerCase().replace(/^["']|["']$/g, "").trim();
    if (clean === "bearer" || clean === "basic" || clean.startsWith("bearer ") || clean.startsWith("basic "))
      return m;
    return `${p1}[redacted]`;
  });
  return s;
}
function truncateLog(text2, max = MAX_LOG_STRING_LENGTH) {
  return text2.length > max ? `${text2.slice(0, max)}...(세부 로그 생략)` : text2;
}
function safeDetails(details) {
  if (details === undefined)
    return;
  if (details instanceof Error) {
    return {
      name: details.name,
      message: truncateLog(redactSensitive(details.message)),
      code: details.code,
      ...details.stack ? { stack: truncateLog(redactSensitive(details.stack)) } : {}
    };
  }
  if (typeof details === "string") {
    return truncateLog(redactSensitive(details));
  }
  try {
    return JSON.parse(JSON.stringify(details, (_k, v) => {
      if (typeof v === "string") {
        return truncateLog(redactSensitive(v));
      }
      return v;
    }));
  } catch {
    return truncateLog(redactSensitive(String(details)));
  }
}
function detailReason(details, line) {
  const d = details && typeof details === "object" ? details : {};
  const error = d.error && typeof d.error === "object" ? d.error : d;
  const message = typeof error.message === "string" ? error.message.trim() : "";
  const code = typeof error.code === "string" ? error.code : "";
  if (!message)
    return "";
  if (line.includes(message))
    return code;
  return (code ? `${code}: ${message}` : message).slice(0, 500);
}
function createRunLog(options = {}) {
  const limit = options.limit ?? RUN_LOG_LIMIT;
  const now = options.now ?? (() => new Date);
  let entries = [];
  let seq = 0;
  return {
    append(level, scope, message, details) {
      seq += 1;
      const formattedMessage = brandLogMessage(truncateLog(redactSensitive(message)));
      const entry = { seq, at: now().toISOString(), level, scope, message: formattedMessage };
      const d = safeDetails(details);
      if (d !== undefined)
        entry.details = d;
      entries.push(entry);
      if (entries.length > limit)
        entries = entries.slice(entries.length - limit);
      if (level === "warn" || level === "error") {
        try {
          const reason = detailReason(d, entry.message);
          options.host?.log[level](`[Inlay:${scope}] ${entry.message}${reason ? ` (${reason})` : ""}`);
        } catch {}
      }
      options.events?.emit("log.appended", { entry });
      return entry;
    },
    list(opts = {}) {
      const since = opts.sinceSeq ?? 0;
      const filtered = entries.filter((e) => e.seq > since);
      const max = opts.limit && opts.limit > 0 ? Math.floor(opts.limit) : filtered.length;
      return filtered.slice(Math.max(0, filtered.length - max)).map((e) => ({ ...e }));
    },
    clear() {
      entries = [];
    }
  };
}

// src/backend/services/sources.ts
var SOURCES_CACHE_TTL_MS = 30000;
function uniqueTrimmed(values) {
  return [...new Set(values.map(str).filter(Boolean))];
}
function createSourcesService(deps) {
  const { host, userId } = deps;
  const cache = new TtlCache(SOURCES_CACHE_TTL_MS, 256, deps.now ?? Date.now);
  let generation = 0;
  async function cached(key, load) {
    const hit = cache.get(key);
    if (hit !== undefined)
      return hit;
    const started = generation;
    const value = await load();
    return started === generation ? cache.set(key, value) : value;
  }
  function toChatInfo(dto) {
    const metadata = asRecord2(dto.metadata);
    const group = metadata.group === true || metadata.group === 1;
    return {
      chatId: str(dto.id),
      characterId: str(dto.character_id),
      groupCharacterIds: group ? uniqueTrimmed(asArray2(metadata.character_ids)) : [],
      personaId: str(metadata.persona_id) || null
    };
  }
  function toPersonaInfo(dto) {
    return { personaId: str(dto.id), name: str(dto.name) };
  }
  async function chatInfo(chatId) {
    let dto;
    try {
      dto = await host.chats.get(chatId, userId);
    } catch (error) {
      throw new RpcFailure({ code: "provider-error", message: `Could not read chat ${chatId}: ${errorMessage(error)}`, retryable: true });
    }
    if (!dto)
      fail("not-found", `Chat not found: ${chatId}`, { detailCode: "CHAT_NOT_FOUND" });
    return toChatInfo(asRecord2(dto));
  }
  async function activePersona() {
    try {
      const active = await host.personas.getActive(userId);
      const dto = active ?? await host.personas.getDefault(userId);
      return dto ? toPersonaInfo(asRecord2(dto)) : null;
    } catch {
      return null;
    }
  }
  return {
    async getCharacter(characterId) {
      const id = str(characterId);
      return cached(`char:${id}`, async () => {
        let dto;
        try {
          dto = await host.characters.get(id, userId);
        } catch (error) {
          throw new RpcFailure({ code: "provider-error", message: `Could not read character ${id}: ${errorMessage(error)}`, retryable: true });
        }
        if (!dto)
          fail("not-found", `Character not found: ${id}`, { detailCode: "CHARACTER_NOT_FOUND" });
        const r = asRecord2(dto);
        return { characterId: str(r.id), name: str(r.name) };
      });
    },
    async getActiveChat() {
      try {
        const dto = await host.chats.getActive(userId);
        return dto ? toChatInfo(asRecord2(dto)) : null;
      } catch {
        return null;
      }
    },
    getChat: (chatId) => chatInfo(str(chatId)),
    async getActivePersona(chatId) {
      if (chatId) {
        const chat2 = await chatInfo(chatId).catch(() => null);
        if (chat2?.personaId) {
          const dto = await host.personas.get(chat2.personaId, userId).catch(() => null);
          if (dto)
            return toPersonaInfo(asRecord2(dto));
        }
      }
      return activePersona();
    },
    invalidate(characterId) {
      generation += 1;
      if (!characterId)
        cache.clear();
      else
        cache.delete(`char:${characterId}`);
    }
  };
}

// src/backend/services/storage.ts
var CONFIG_PARTS = [
  { part: "model", kind: "config-model", path: STORAGE_PATHS.configModel },
  { part: "settings", kind: "config-settings", path: STORAGE_PATHS.configSettings },
  { part: "artistsGlobal", kind: "artists-global", path: STORAGE_PATHS.artistsGlobal },
  { part: "animaArtists", kind: "anima-artists", path: STORAGE_PATHS.animaArtists }
];
var CONFIG_QUEUE_KEY = "\x00config";
function storageFailure(message, error, detailCode) {
  return new RpcFailure({ code: "storage-error", message, retryable: true, ...detailCode ? { detailCode } : {}, ...error !== undefined ? { details: { cause: errorMessage(error) } } : {} }, { cause: error });
}
function normalizePath(path) {
  return path.replace(/\\/g, "/").replace(/^\/+/, "");
}
function createStorageService(host, userId, options = {}) {
  const us = host.userStorage;
  const queue = new KeyedQueue;
  const now = options.now ?? (() => new Date);
  let schemaChecked = null;
  let configCache = null;
  let configGeneration = 0;
  const setConfigCache = (state) => {
    configCache = state;
    configGeneration += 1;
  };
  const log = (level, message, details) => options.log?.append(level, "storage", message, details);
  async function readRaw(path) {
    let text2;
    try {
      text2 = await us.read(path, userId);
    } catch (error) {
      let exists = true;
      try {
        exists = await us.exists(path, userId);
      } catch {}
      if (!exists)
        return;
      throw storageFailure(`Could not read ${path}.`, error);
    }
    if (!text2.trim())
      return;
    try {
      return JSON.parse(text2);
    } catch (error) {
      throw storageFailure(`Stored file ${path} is not valid JSON.`, error, "STORAGE_CORRUPT_JSON");
    }
  }
  async function ensureSchemaMarker() {
    if (!schemaChecked) {
      schemaChecked = (async () => {
        const marker = asRecord2(await readRaw(STORAGE_PATHS.schema).catch(() => ({ unreadable: true })));
        if (marker.unreadable)
          return;
        if (marker.schema === STORAGE_SCHEMA) {
          if (Number(marker.version) > STORAGE_LAYOUT_VERSION)
            log("warn", `Storage layout v${marker.version} is newer than this build (v${STORAGE_LAYOUT_VERSION}).`);
          return;
        }
        await us.write(STORAGE_PATHS.schema, JSON.stringify({ schema: STORAGE_SCHEMA, version: STORAGE_LAYOUT_VERSION, createdAt: now().toISOString() }), userId);
      })().catch((error) => {
        schemaChecked = null;
        log("warn", "Could not write the storage schema marker.", errorMessage(error));
      });
    }
    await schemaChecked;
  }
  async function writeRaw(path, value) {
    await ensureSchemaMarker();
    try {
      await us.write(path, JSON.stringify(value), userId);
    } catch (error) {
      throw storageFailure(`Could not write ${path}.`, error);
    }
  }
  async function readVersioned(kind, path) {
    const raw = await readRaw(path);
    if (raw === undefined)
      return { raw, value: undefined, tooNew: false, migrated: false };
    const result = migrateStoredFile(kind, raw);
    if (result.tooNew)
      log("warn", `${path} was written by a newer build (v${result.fromVersion}); it is read best effort and will not be overwritten.`);
    else if (result.applied.length)
      log("info", `Migrated ${path}: ${result.applied.join(", ")}`);
    return { raw, value: result.value, tooNew: result.tooNew, migrated: result.applied.length > 0 };
  }
  function assertWritable(tooNew, path) {
    if (tooNew)
      throw storageFailure(`${path} was written by a newer version of Inlay Illustrator and cannot be changed by this version.`, undefined, "STORAGE_FILE_TOO_NEW");
  }
  async function loadConfigState() {
    if (configCache)
      return configCache;
    const generation = configGeneration;
    const parts = {};
    const stored = {};
    const tooNew = new Set;
    for (const { part, kind, path } of CONFIG_PARTS) {
      const read = await readVersioned(kind, path);
      if (read.value === undefined)
        continue;
      parts[part] = read.value;
      stored[part] = JSON.stringify(read.raw);
      if (read.tooNew)
        tooNew.add(path);
    }
    const state = { config: mergeStoredConfig(parts), stored, tooNew };
    if (generation !== configGeneration)
      return configCache ?? state;
    configCache = state;
    return state;
  }
  function withVersion(kind, value) {
    return { ...value, version: STORAGE_FILE_VERSIONS[kind] };
  }
  const service = {
    invalidateCache() {
      setConfigCache(null);
    },
    async readJson(path, fallback) {
      const raw = await readRaw(normalizePath(path));
      return raw === undefined ? fallback : raw;
    },
    async writeJson(path, value) {
      const p = normalizePath(path);
      await queue.run(p, () => writeRaw(p, value));
    },
    async updateJson(path, fallback, mutate) {
      const p = normalizePath(path);
      return queue.run(p, async () => {
        const raw = await readRaw(p);
        const current = raw === undefined ? jsonClone2(fallback) : raw;
        const next = await mutate(current);
        await writeRaw(p, next);
        return next;
      });
    },
    async readBinary(path) {
      const p = normalizePath(path);
      try {
        return await us.readBinary(p, userId);
      } catch (error) {
        let exists = true;
        try {
          exists = await us.exists(p, userId);
        } catch {}
        if (!exists)
          return null;
        throw storageFailure(`Could not read ${p}.`, error);
      }
    },
    async writeBinary(path, data) {
      const p = normalizePath(path);
      await queue.run(p, async () => {
        await ensureSchemaMarker();
        try {
          await us.writeBinary(p, data, userId);
        } catch (error) {
          throw storageFailure(`Could not write ${p}.`, error);
        }
      });
    },
    async delete(path) {
      const p = normalizePath(path);
      await queue.run(p, async () => {
        try {
          await us.delete(p, userId);
        } catch (error) {
          let exists = true;
          try {
            exists = await us.exists(p, userId);
          } catch {}
          if (exists)
            throw storageFailure(`Could not delete ${p}.`, error);
        }
      });
    },
    async list(prefix) {
      const p = normalizePath(prefix);
      let entries;
      try {
        entries = await us.list(p, userId);
      } catch {
        return [];
      }
      const dir = p === "" || p.endsWith("/") ? p : `${p}/`;
      return (Array.isArray(entries) ? entries : []).filter((e) => typeof e === "string" && e.length > 0).map((e) => `${dir}${normalizePath(e)}`);
    },
    async loadConfig() {
      return jsonClone2((await loadConfigState()).config);
    },
    async updateConfig(mutate) {
      const config2 = await queue.run(CONFIG_QUEUE_KEY, async () => {
        const state = await loadConfigState();
        const next = normalizeConfig(await mutate(jsonClone2(state.config)));
        const split = splitConfigForStorage(next);
        const previous = splitConfigForStorage(state.config);
        const stored = { ...state.stored };
        const writes = [];
        for (const { part, kind, path } of CONFIG_PARTS) {
          const value = withVersion(kind, asRecord2(split[part]));
          const text2 = JSON.stringify(value);
          if (stored[part] === text2)
            continue;
          if (state.tooNew.has(path)) {
            if (JSON.stringify(split[part] ?? {}) === JSON.stringify(previous[part] ?? {}))
              continue;
            assertWritable(true, path);
          }
          writes.push({ part, path, value, text: text2 });
        }
        try {
          for (const write of writes) {
            await writeRaw(write.path, write.value);
            stored[write.part] = write.text;
          }
        } catch (error) {
          setConfigCache(null);
          throw error;
        }
        setConfigCache({ config: next, stored, tooNew: state.tooNew });
        return next;
      });
      options.events?.emit("config.changed", { config: jsonClone2(config2) });
      return jsonClone2(config2);
    }
  };
  return service;
}

// src/backend/fork/services.ts
var INSPECTOR_LIMIT = 40;
function abortError2() {
  try {
    return new DOMException("The operation was aborted.", "AbortError");
  } catch {
    const e = new Error("The operation was aborted.");
    e.name = "AbortError";
    return e;
  }
}
function createForkServices(deps) {
  const { storage: storage2, events, log } = deps;
  let current = normalizeForkSettings({});
  let loaded = null;
  const settings = {
    get() {
      loaded ??= storage2.readJson(FORK_SETTINGS_PATH, {}).then((raw) => current = normalizeForkSettings(raw)).catch((error) => {
        log.append("warn", "fork", `Fork settings unreadable, using defaults: ${error instanceof Error ? error.message : String(error)}`);
        return current;
      });
      return loaded;
    },
    cached: () => current,
    async set(next) {
      const value = normalizeForkSettings(next);
      await storage2.writeJson(FORK_SETTINGS_PATH, value);
      current = value;
      loaded = Promise.resolve(value);
      events.emit("fork.settings.changed", { settings: value });
      return value;
    }
  };
  settings.get();
  let entries = [];
  let seq = 0;
  const push = (entry) => {
    entries = [entry, ...entries].slice(0, INSPECTOR_LIMIT);
    events.emit("fork.inspector.appended", { entry });
  };
  const inspector = {
    record(entry) {
      if (!current.inspectorEnabled)
        return;
      push({ ...entry, seq: ++seq, at: new Date().toISOString() });
    },
    list: () => entries,
    clear() {
      entries = [];
    }
  };
  const pending = new Map;
  let reviewSeq = 0;
  const emitReviews = () => events.emit("fork.review.changed", { reviews: [...pending.values()].map((p) => p.request) });
  const review = {
    request(input, signal) {
      if (signal?.aborted)
        return Promise.reject(abortError2());
      const reviewId = `review-${Date.now().toString(36)}-${++reviewSeq}`;
      const request = { ...input, reviewId, at: new Date().toISOString() };
      return new Promise((resolve, reject) => {
        const onAbort = () => {
          if (pending.delete(reviewId))
            emitReviews();
          reject(abortError2());
        };
        signal?.addEventListener("abort", onAbort, { once: true });
        pending.set(reviewId, {
          request,
          resolve: (decision) => {
            signal?.removeEventListener("abort", onAbort);
            resolve(decision);
          }
        });
        emitReviews();
      });
    },
    resolve(decision) {
      const entry = pending.get(decision.reviewId);
      if (!entry)
        return false;
      pending.delete(decision.reviewId);
      entry.resolve(decision);
      emitReviews();
      return true;
    },
    list: () => [...pending.values()].map((p) => p.request)
  };
  const profilePath = (key) => `${FORK_PROFILES_DIR}${key}.json`;
  const profiles = {
    async load(key) {
      try {
        return normalizeStreamProfiles(await storage2.readJson(profilePath(key), []));
      } catch {
        return [];
      }
    },
    async save(key, list) {
      const value = normalizeStreamProfiles(list);
      await storage2.writeJson(profilePath(key), value);
      events.emit("fork.profiles.changed", { key });
      return value;
    },
    async upsertFromModel(key, items) {
      const next = await storage2.updateJson(profilePath(key), [], (raw) => mergeModelProfiles(normalizeStreamProfiles(raw), items));
      events.emit("fork.profiles.changed", { key });
      return normalizeStreamProfiles(next);
    }
  };
  return { settings, inspector, review, profiles };
}
function errorText2(error) {
  return error instanceof Error ? error.message : String(error);
}
function withoutBlanks(request) {
  const next = { ...request, prompt: blankToSpace(request.prompt), negativePrompt: blankToSpace(request.negativePrompt ?? "") };
  if (request.novelai?.characters) {
    next.novelai = {
      ...request.novelai,
      characters: request.novelai.characters.map((c) => ({ ...c, prompt: blankToSpace(c.prompt), negativePrompt: blankToSpace(c.negativePrompt ?? "") }))
    };
  }
  return next;
}
function wrapImageService(inner, fork2) {
  return {
    ...inner,
    async generate(request, options = {}) {
      const extras = request;
      const settings = await fork2.settings.get();
      const purpose = extras.forkPurpose ?? request.purpose;
      const req = settings.blankToSpace ? withoutBlanks(request) : request;
      const started = Date.now();
      const base = {
        purpose,
        prompt: req.prompt,
        negativePrompt: req.negativePrompt,
        characters: (req.novelai?.characters ?? []).map((c) => ({ prompt: c.prompt, negativePrompt: c.negativePrompt })),
        width: req.width,
        height: req.height,
        ...extras.forkSource ? { source: extras.forkSource } : {}
      };
      try {
        const result = await inner.generate(req, options);
        fork2.inspector.record({ ...base, provider: result.lumiverseProvider || result.provider, model: result.model, seed: result.seed, imageId: result.imageId, url: result.url, error: "", durationMs: Date.now() - started });
        return result;
      } catch (error) {
        fork2.inspector.record({ ...base, provider: "", model: req.model ?? "", seed: String(req.seed ?? ""), imageId: "", url: "", error: errorText2(error), durationMs: Date.now() - started });
        throw error;
      }
    }
  };
}

// src/backend/services/index.ts
function createServices(host, userId) {
  const events = createEventBus(host, userId);
  const log = createRunLog({ events, host });
  const storage2 = createStorageService(host, userId, { events, log });
  const loadConfig = () => storage2.loadConfig();
  const fork2 = createForkServices({ storage: storage2, events, log });
  const images = wrapImageService(createImageService({ host, userId, loadConfig, log }), fork2);
  const sources = createSourcesService({ host, userId });
  return { host, userId, storage: storage2, images, sources, events, log, fork: fork2 };
}
function createServicesRegistry(host, factory = createServices) {
  const byUser = new Map;
  const get = (userId) => {
    const key = userId ?? "";
    let services = byUser.get(key);
    if (!services)
      byUser.set(key, services = factory(host, userId));
    return services;
  };
  return { get, all: () => [...byUser.values()] };
}

// src/backend/runtime.ts
function disposeAll(mods) {
  for (const mod of Object.values(mods)) {
    try {
      mod?.dispose?.();
    } catch {}
  }
}
function createBackendRuntime(options) {
  const servicesByUser = createServicesRegistry(options.host, options.createServices);
  const modulesByUser = new Map;
  let first = null;
  let owner;
  const runtimeUser = (userId) => {
    if (first === null)
      first = userId;
    owner ??= userId;
    return userId === undefined || userId === owner ? first : userId;
  };
  const registry = {
    get: (userId) => servicesByUser.get(runtimeUser(userId)),
    all: () => servicesByUser.all()
  };
  const modules = (userId) => {
    const user = runtimeUser(userId);
    const key = user ?? "";
    let current = modulesByUser.get(key);
    if (current)
      return current;
    const services = servicesByUser.get(user);
    current = {};
    modulesByUser.set(key, current);
    const get = () => modulesByUser.get(key);
    try {
      for (const factory of options.modules)
        Object.assign(current, factory(services, get));
    } catch (error) {
      modulesByUser.delete(key);
      disposeAll(current);
      throw error;
    }
    return current;
  };
  const context = (userId, meta = {}) => ({
    ...registry.get(userId),
    ...meta,
    modules: modules(userId)
  });
  const router = createRouter({
    host: options.host,
    handlers: options.handlers ?? allHandlers(),
    getContext: (userId, meta) => context(userId, { clientId: meta.clientId, frontendSessionId: meta.frontendSessionId }),
    onError: (error, meta) => {
      if (error.code === "cancelled")
        return;
      registry.get(meta.userId).log.append("warn", "rpc", `${meta.method} failed: ${error.message}`, { code: error.code, detailCode: error.detailCode });
    }
  });
  return {
    registry,
    router,
    services: (userId) => registry.get(userId),
    modules,
    context,
    users: () => [...modulesByUser.keys()].map((key) => key === "" ? undefined : key),
    async handleFrontendMessage(payload, userId, frontendSessionId) {
      return router.handleFrontendMessage(payload, userId, frontendSessionId);
    },
    dispose() {
      for (const mods of modulesByUser.values())
        disposeAll(mods);
      modulesByUser.clear();
    }
  };
}

// src/backend.ts
var forkModule = (services) => createForkModule(services);
var runtime = createBackendRuntime({ host: spindle, modules: [forkModule] });
function errorText3(error) {
  return error instanceof Error ? error.message : String(error);
}
spindle.registerInterceptor(async (messages, context) => {
  try {
    const streaming = runtime.modules(context?.userId).fork.streaming;
    if ((await runtime.services(context?.userId).fork?.settings.get())?.streaming.enabled)
      ensureRenderHook2();
    return await streaming.intercept(messages, { chatId: context?.chatId, characterId: context?.characterId ?? null, generationType: context?.generationType });
  } catch (error) {
    try {
      runtime.services(context?.userId).log.append("error", "stream", `Interceptor failed: ${errorText3(error)}`);
    } catch {}
    return messages;
  }
});
var renderHookInstalled = false;
function ensureRenderHook2() {
  if (renderHookInstalled)
    return;
  renderHookInstalled = true;
  try {
    spindle.registerMessageContentProcessor(async (ctx) => {
      if (ctx.origin !== "render")
        return;
      try {
        const out = runtime.modules(ctx.userId).fork.streaming.renderContent({ chatId: ctx.chatId, content: ctx.content, isUser: ctx.isUser });
        return out === null ? undefined : { content: out };
      } catch {
        return;
      }
    }, 60);
  } catch (error) {
    spindle.log.warn(`Streaming mode display hook unavailable: ${errorText3(error)}`);
  }
}
setRenderHookInstaller(ensureRenderHook2);
function forUser(userId, run) {
  const targets = userId !== undefined ? [userId] : runtime.users().length ? runtime.users() : [undefined];
  for (const target of targets) {
    Promise.resolve().then(() => run(target)).catch((error) => {
      try {
        runtime.services(target).log.append("error", "host-event", errorText3(error));
      } catch {}
    });
  }
}
spindle.on("GENERATION_ENDED", (payload, userId) => {
  forUser(userId, async (user) => {
    await runtime.services(user).fork?.settings.get();
    await runtime.modules(user).fork.streaming.onGenerationEnded(payload);
  });
});
spindle.on("STREAM_TOKEN_RECEIVED", (payload, userId) => {
  forUser(userId, (user) => runtime.modules(user).fork.streaming.onToken(payload));
});
spindle.on("GENERATION_STARTED", (payload, userId) => {
  forUser(userId, (user) => runtime.modules(user).fork.streaming.onGenerationStarted(payload));
});
spindle.on("GENERATION_STOPPED", (payload, userId) => {
  forUser(userId, (user) => runtime.modules(user).fork.streaming.onGenerationStopped(payload));
});
spindle.on("MESSAGE_SWIPED", (payload, userId) => {
  forUser(userId, (user) => runtime.modules(user).fork.streaming.onMessageSwiped(payload));
});
spindle.on("MESSAGE_DELETED", (payload, userId) => {
  forUser(userId, (user) => runtime.modules(user).fork.streaming.onMessageDeleted(payload));
});
for (const event of ["CHARACTER_EDITED", "CHARACTER_DELETED"]) {
  spindle.on(event, (payload, userId) => {
    forUser(userId, (user) => {
      const characterId = payload?.characterId ?? payload?.id;
      runtime.services(user).sources.invalidate(typeof characterId === "string" ? characterId : undefined);
    });
  });
}
spindle.onFrontendMessage(async (payload, userId, frontendSessionId) => {
  try {
    await runtime.handleFrontendMessage(payload, userId, frontendSessionId);
  } catch (error) {
    try {
      runtime.services(userId).log.append("error", "frontend", errorText3(error));
    } catch {
      spindle.log.error(`Inlay Illustrator frontend message failed: ${errorText3(error)}`);
    }
  }
});
spindle.log.info("Inlay Illustrator (streaming) loaded.");
