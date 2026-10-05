// Generated once by scripts/migrate-content.ts, then edited by hand. Do not regenerate.
import type { Technique } from "../schema";

export const setPiecesTechniques = [
  {
    "id": "free_kick",
    "name": "Free Kick",
    "emoji": "🥊",
    "alias": "Dead Ball Strike",
    "category": "set_pieces",
    "difficulty": "Advanced",
    "phases": [
      "Run-Up Shape",
      "Plant Foot",
      "Contact Zone",
      "Follow-Through",
      "Wall Clearance",
      "Ball Flight"
    ],
    "checklist": [
      "Is approach angle appropriate for intended technique?",
      "Is plant foot beside ball at correct distance?",
      "Is contact zone correct for intended trajectory?",
      "Does follow-through match the intended technique?"
    ],
    "filmingTips": [
      "45° side angle behind ball, 12–15 ft",
      "Full run-up and strike visible — wall useful but not essential",
      "Slow-mo captures spin and contact"
    ]
  },
  {
    "id": "fk_near_post",
    "name": "Near Post Free Kick",
    "emoji": "📐",
    "alias": "Up and Over the Wall",
    "category": "set_pieces",
    "difficulty": "Advanced",
    "phases": [
      "Run-Up",
      "Contact Over the Ball",
      "Wall Clearance",
      "Dip Onset",
      "Near Post Accuracy",
      "Head Position"
    ],
    "checklist": [
      "Is contact made over the top of the ball to create dip?",
      "Does the ball clear the wall?",
      "Does it dip sharply rather than simply dropping?",
      "Is the target the near post side of the goal?"
    ],
    "filmingTips": [
      "Behind the ball and slightly to the side — wall, ball and goal all in frame",
      "Slow-mo strongly recommended: the dip happens fast"
    ]
  },
  {
    "id": "fk_far_post",
    "name": "Far Post Free Kick",
    "emoji": "💫",
    "alias": "Curling Power to Far Post",
    "category": "set_pieces",
    "difficulty": "Advanced",
    "phases": [
      "Run-Up Angle",
      "Contact on Outside of Ball",
      "Wall Clearance",
      "Curl Amount",
      "Far Post Accuracy",
      "Head Position"
    ],
    "checklist": [
      "Is the run-up angled rather than straight?",
      "Is contact made on the outside half of the ball?",
      "Does the ball bend around or over the wall?",
      "Does the curl carry it toward the far corner?"
    ],
    "filmingTips": [
      "Behind the ball and slightly to the side — wall, ball and goal all in frame",
      "Keep both posts visible so the curl can be judged"
    ]
  },
  {
    "id": "corner_kick",
    "name": "Corner Kick",
    "emoji": "🚩",
    "alias": "Corner Delivery",
    "category": "set_pieces",
    "difficulty": "Intermediate",
    "phases": [
      "Approach Angle",
      "Plant Foot",
      "Contact Zone",
      "Follow-Through",
      "Delivery Height",
      "Ball Swing"
    ],
    "checklist": [
      "Is approach at correct angle for inswing or outswing?",
      "Is body open toward target zone?",
      "Is contact on inside-front of ball for inswing or inside-back for outswing?"
    ],
    "filmingTips": [
      "Behind ball at 45° side angle, 10–12 ft",
      "Full delivery motion visible — landing zone optional",
      "Landscape mode"
    ]
  },
  {
    "id": "penalty",
    "name": "Penalty Kick",
    "emoji": "⚪",
    "alias": "Spot Kick",
    "category": "set_pieces",
    "difficulty": "Intermediate",
    "phases": [
      "Run-Up Rhythm",
      "Approach Confidence",
      "Plant Foot",
      "Contact Zone",
      "Follow-Through",
      "Placement Decision"
    ],
    "checklist": [
      "Is the run-up deliberate and consistent?",
      "Does the player look at the chosen corner then eyes down before striking?",
      "Is the ankle locked at contact?",
      "Is the follow-through in the direction of placement?"
    ],
    "filmingTips": [
      "Side-on, full body in frame — NOT behind or facing goal",
      "Run-up, contact, and follow-through all visible",
      "Slow-mo helps see ankle lock"
    ]
  }
] satisfies Technique[];
