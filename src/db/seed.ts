// The prescribed programme. Contains NO personal data: the profile is entered on-device.
import type {
  AmrapTemplate,
  Exercise,
  MobilityRoutine,
  Settings,
  WorkoutTemplate,
} from './types';

export const SEED_VERSION = 1;

type E = Omit<Exercise, 'uses'> & { uses?: Exercise['uses'] };
const S = (e: E): Exercise => ({ uses: ['strength'], ...e });
const C = (e: E): Exercise => ({ uses: ['conditioning'], ...e });
const M = (e: E): Exercise => ({ uses: ['mobility'], ...e });

const CLEAR =
  'Only use if tolerated and cleared by your physiotherapist. The app cannot determine whether an exercise is safe for your knees.';

export const EXERCISES: Exercise[] = [
  // ---------------- Lower body: deadlift family ----------------
  S({ id: 'conventional-deadlift', name: 'Conventional deadlift', region: 'lower', loadType: 'barbell', groups: ['deadlift'], increment: 5, defaultRest: 150,
    instructions: 'Bar over mid-foot, shins close. Hinge to grip, chest up, lats tight. Push the floor away, keep the bar against your legs, lock out with glutes. Lower under control.',
    cues: ['Brace before every rep', 'Bar stays close', 'Knees track over toes — resist caving in', 'No grinding: stop with reps in reserve'] }),
  S({ id: 'trap-bar-deadlift', name: 'Trap-bar deadlift', region: 'lower', loadType: 'barbell', groups: ['deadlift'], increment: 5, defaultRest: 150,
    instructions: 'Stand centred in the trap bar. Hinge and bend knees to grip handles. Brace, drive through mid-foot, stand tall. Lower with control.',
    cues: ['Neutral spine', 'Knees out in line with toes', 'Even pressure through both feet'] }),
  S({ id: 'high-handle-trap-bar-deadlift', name: 'High-handle trap-bar deadlift', region: 'lower', loadType: 'barbell', groups: ['deadlift'], increment: 5, defaultRest: 150,
    instructions: 'Trap-bar deadlift using the raised handles to shorten range of motion and reduce knee bend.',
    cues: ['Hips back first', 'Brace and stand tall'] }),
  S({ id: 'block-deadlift', name: 'Block / elevated deadlift', region: 'lower', loadType: 'barbell', groups: ['deadlift'], increment: 5, defaultRest: 150,
    instructions: 'Deadlift from blocks or plates so the bar starts higher, reducing knee flexion. Record the starting height.',
    cues: ['Same set-up as conventional', 'Record start height so sessions are comparable'] }),
  S({ id: 'elevated-kb-deadlift', name: 'Elevated kettlebell deadlift', region: 'lower', loadType: 'single', groups: ['deadlift'], increment: 4, defaultRest: 120,
    instructions: 'Kettlebell on a step or plates between the feet. Hinge, grip, brace and stand up.',
    cues: ['Hips back', 'Squeeze glutes at the top'] }),
  S({ id: 'romanian-deadlift', name: 'Romanian deadlift', region: 'lower', loadType: 'barbell', groups: ['deadlift', 'posterior'], increment: 2.5, defaultRest: 120,
    instructions: 'Start standing. Soft knees, push hips back and slide the bar down the thighs until you feel a hamstring stretch, spine neutral. Drive hips forward to stand.',
    cues: ['Knees stay soft and still', 'Stop where your back stays neutral', 'Bar close to legs'] }),
  S({ id: 'db-romanian-deadlift', name: 'Dumbbell Romanian deadlift', region: 'lower', loadType: 'dumbbell_pair', groups: ['posterior', 'deadlift'], increment: 2, defaultRest: 120,
    instructions: 'Romanian deadlift holding a dumbbell in each hand. Weight is entered per dumbbell.',
    cues: ['Hips back', 'Dumbbells close to legs'] }),
  // ---------------- Squat / quad ----------------
  S({ id: 'goblet-squat-box', name: 'Goblet squat to box', region: 'lower', loadType: 'single', groups: ['squat-quad'], increment: 2, defaultRest: 90,
    instructions: 'Hold a dumbbell or kettlebell at the chest. Sit back and down to touch a box at a comfortable height, then stand. Record box height.',
    cues: ['Knees track over toes — push them out', 'Control the descent, light touch on the box', 'Choose a box height that is comfortable'] }),
  S({ id: 'goblet-squat', name: 'Goblet squat', region: 'lower', loadType: 'single', groups: ['squat-quad'], increment: 2, defaultRest: 90,
    instructions: 'Weight at the chest, squat to a comfortable depth with control, stand tall. Record your depth.',
    cues: ['Knees out', 'Chest up', 'Depth only as far as comfortable'] }),
  S({ id: 'bodyweight-box-squat', name: 'Bodyweight box squat', region: 'lower', loadType: 'bodyweight', groups: ['squat-quad'], increment: 0, defaultRest: 60,
    instructions: 'Arms forward for balance, sit to a box and stand back up with control.' }),
  S({ id: 'sit-to-stand', name: 'Controlled sit-to-stand', region: 'lower', loadType: 'bodyweight', groups: ['squat-quad'], increment: 0, defaultRest: 60,
    instructions: 'From a chair, lean forward, stand up slowly through both feet, and sit back down with control.' }),
  S({ id: 'front-squat-light', name: 'Light front squat (clearance required)', region: 'lower', loadType: 'barbell', groups: ['squat-quad'], increment: 2.5, defaultRest: 120,
    instructions: 'Bar on front of shoulders, elbows high. Squat to a comfortable, pain-free depth. Light loads only.',
    caution: CLEAR }),
  S({ id: 'seated-leg-extension', name: 'Seated leg extension', region: 'lower', loadType: 'machine', groups: ['squat-quad'], increment: 2.5, defaultRest: 90,
    instructions: 'Pad on lower shin, knee aligned with machine pivot. Extend smoothly, pause briefly, lower slowly. Limit range of motion if needed.',
    cues: ['Slow lowering', 'Set a range-of-motion stop if advised'] }),
  S({ id: 'terminal-knee-extension', name: 'Supported terminal knee extension', region: 'lower', loadType: 'machine', groups: ['squat-quad'], increment: 0, defaultRest: 60,
    instructions: 'Band behind the knee anchored in front. From slight bend, straighten the knee fully against the band, squeeze the quad, return slowly. Hold support for balance.' }),
  S({ id: 'quad-isometric', name: 'Quad isometric contraction', uses: ['strength', 'mobility'], region: 'lower', loadType: 'timed', groups: ['squat-quad', 'knee-rehab'], increment: 0, defaultRest: 30,
    instructions: 'Sitting or lying with leg straight, tighten the thigh muscle to press the back of the knee down. Hold, then relax.' }),
  // ---------------- Posterior chain ----------------
  S({ id: 'barbell-hip-thrust', name: 'Barbell hip thrust', region: 'lower', loadType: 'barbell', groups: ['posterior'], increment: 5, defaultRest: 90,
    instructions: 'Upper back on a bench, bar padded over hips. Drive hips up until torso is level, chin tucked, ribs down. Lower with control.' }),
  S({ id: 'glute-bridge', name: 'Glute bridge', uses: ['strength', 'mobility'], region: 'lower', loadType: 'bodyweight', groups: ['posterior', 'hips'], increment: 0, defaultRest: 60,
    instructions: 'Lying on your back, knees bent, feet flat. Tilt pelvis back slightly, then lift hips by squeezing glutes. Pause, lower slowly.' }),
  S({ id: 'lying-leg-curl', name: 'Lying leg curl', region: 'lower', loadType: 'machine', groups: ['posterior'], increment: 2.5, defaultRest: 90,
    instructions: 'Lie face down, pad above heels, knees just off the bench. Curl smoothly, pause, lower slowly. Keep hips down.' }),
  S({ id: 'seated-leg-curl', name: 'Seated leg curl', region: 'lower', loadType: 'machine', groups: ['posterior'], increment: 2.5, defaultRest: 90,
    instructions: 'Thigh pad secure, knee aligned with pivot. Curl down, pause, return slowly.' }),
  S({ id: 'cable-pull-through', name: 'Cable pull-through', region: 'lower', loadType: 'cable', groups: ['posterior'], increment: 2.5, defaultRest: 90,
    instructions: 'Face away from a low cable with rope between legs. Hinge hips back, then drive hips forward to stand tall.' }),
  // ---------------- Upper body ----------------
  S({ id: 'incline-bench-press', name: 'Incline bench press', region: 'upper', loadType: 'barbell', groups: ['horizontal-push'], increment: 2.5, defaultRest: 90,
    instructions: 'Bench at 30–45°. Shoulder blades back and down, lower bar to upper chest, press up and slightly back.',
    cues: ['Feet planted', 'Elbows ~45°', 'Controlled lowering'] }),
  S({ id: 'db-incline-press', name: 'Dumbbell incline press', region: 'upper', loadType: 'dumbbell_pair', groups: ['horizontal-push'], increment: 2, defaultRest: 90,
    instructions: 'Incline bench, press dumbbells from chest level to above shoulders. Weight is per dumbbell.' }),
  S({ id: 'db-bench-press', name: 'Dumbbell bench press', region: 'upper', loadType: 'dumbbell_pair', groups: ['horizontal-push'], increment: 2, defaultRest: 120,
    instructions: 'Flat bench, shoulder blades pinned, lower dumbbells to chest level with elbows ~45°, press up. Weight is per dumbbell.' }),
  S({ id: 'barbell-bench-press', name: 'Barbell bench press', region: 'upper', loadType: 'barbell', groups: ['horizontal-push'], increment: 2.5, defaultRest: 120,
    instructions: 'Flat bench, lower bar to mid-chest, press to lockout.' }),
  S({ id: 'machine-chest-press', name: 'Machine chest press', region: 'upper', loadType: 'machine', groups: ['horizontal-push'], increment: 2.5, defaultRest: 90,
    instructions: 'Handles at mid-chest height, press out smoothly, return slowly.' }),
  S({ id: 'military-press', name: 'Military press', region: 'upper', loadType: 'barbell', groups: ['vertical-push'], increment: 2.5, defaultRest: 120,
    instructions: 'Standing, bar on front of shoulders. Brace glutes and abs, press overhead, head through at the top. Avoid arching the lower back.',
    cues: ['Ribs down — no lower-back arch', 'Squeeze glutes'] }),
  S({ id: 'seated-db-shoulder-press', name: 'Seated dumbbell shoulder press', region: 'upper', loadType: 'dumbbell_pair', groups: ['vertical-push'], increment: 2, defaultRest: 90,
    instructions: 'Seated with back support, press dumbbells overhead. Weight is per dumbbell.' }),
  S({ id: 'wide-grip-lat-pulldown', name: 'Wide-grip lat pulldown', region: 'upper', loadType: 'cable', groups: ['vertical-pull'], increment: 2.5, defaultRest: 90,
    instructions: 'Grip wider than shoulders, lean back slightly, pull bar to upper chest driving elbows down. Control the return.' }),
  S({ id: 'assisted-pull-up', name: 'Assisted pull-up', region: 'upper', loadType: 'assisted', groups: ['vertical-pull'], increment: 2.5, defaultRest: 90,
    instructions: 'Use the assisted machine or band. Record assistance in kg — less assistance is progress.' }),
  S({ id: 'chest-supported-row', name: 'Chest-supported row', region: 'upper', loadType: 'machine', groups: ['horizontal-pull'], increment: 2.5, defaultRest: 90,
    instructions: 'Chest on the pad, pull handles or dumbbells toward lower ribs, squeeze shoulder blades, lower slowly. Change load type in the library if using dumbbells.' }),
  S({ id: 'close-grip-cable-row', name: 'Close-grip cable row', region: 'upper', loadType: 'cable', groups: ['horizontal-pull'], increment: 2.5, defaultRest: 120,
    instructions: 'Sit tall, neutral grip handle, row to the stomach keeping chest up. Avoid rocking.' }),
  S({ id: 'one-arm-db-row', name: 'One-arm dumbbell row', region: 'upper', loadType: 'single', groups: ['horizontal-pull'], increment: 2, defaultRest: 90,
    instructions: 'Hand and knee on a bench, row the dumbbell to the hip. Record reps per side.' }),
  S({ id: 'db-lateral-raise', name: 'Dumbbell lateral raise', region: 'upper', loadType: 'dumbbell_pair', groups: ['lateral-delt'], increment: 1, defaultRest: 60,
    instructions: 'Slight elbow bend, raise dumbbells out to shoulder height leading with elbows, lower slowly. Weight is per dumbbell.' }),
  S({ id: 'cable-lateral-raise', name: 'Cable lateral raise', region: 'upper', loadType: 'cable', groups: ['lateral-delt'], increment: 1.25, defaultRest: 60,
    instructions: 'Low cable, single arm. Raise out to shoulder height, lower slowly. Log reps per side.' }),
  S({ id: 'standing-cable-fly', name: 'Standing cable fly', region: 'upper', loadType: 'cable', groups: ['chest-fly'], increment: 1.25, defaultRest: 60,
    instructions: 'Cables at shoulder height, staggered stance. Hug forward with soft elbows, squeeze chest, return under control. Weight per stack.' }),
  S({ id: 'pec-deck', name: 'Pec deck', region: 'upper', loadType: 'machine', groups: ['chest-fly'], increment: 2.5, defaultRest: 60,
    instructions: 'Sit tall, bring handles together with soft elbows, control the return.' }),
  S({ id: 'db-hammer-curl', name: 'Dumbbell hammer curl', uses: ['strength', 'conditioning'], region: 'upper', loadType: 'dumbbell_pair', groups: ['biceps', 'amrap-upper'], increment: 1, defaultRest: 60,
    instructions: 'Neutral grip, elbows pinned to sides, curl up and lower slowly. Weight is per dumbbell.' }),
  S({ id: 'ez-bar-curl', name: 'EZ bar biceps curl', uses: ['strength', 'conditioning'], region: 'upper', loadType: 'barbell', groups: ['biceps', 'amrap-upper'], increment: 2.5, defaultRest: 60,
    instructions: 'Elbows by your sides, curl the bar without swinging, lower under control.' }),
  S({ id: 'cable-curl', name: 'Cable curl', region: 'upper', loadType: 'cable', groups: ['biceps'], increment: 1.25, defaultRest: 60,
    instructions: 'Low cable, curl the bar up keeping elbows still.' }),
  S({ id: 'db-skull-crusher', name: 'Dumbbell skull crusher', uses: ['strength', 'conditioning'], region: 'upper', loadType: 'dumbbell_pair', groups: ['triceps', 'amrap-upper'], increment: 1, defaultRest: 60,
    instructions: 'Lying on a bench, arms vertical with neutral grip. Bend elbows to lower dumbbells beside the head, extend back up. Weight per dumbbell.' }),
  S({ id: 'cable-pushdown', name: 'Cable triceps pushdown', uses: ['strength', 'conditioning'], region: 'upper', loadType: 'cable', groups: ['triceps', 'amrap-upper'], increment: 1.25, defaultRest: 60,
    instructions: 'Elbows by sides, push the rope or bar down to full extension, return slowly.' }),
  // ---------------- Conditioning (low impact) ----------------
  C({ id: 'stationary-bike', name: 'Stationary bike', region: 'full', loadType: 'cardio', groups: ['amrap-cardio'], increment: 0,
    instructions: 'Seat height so the knee is slightly bent at the bottom. Smooth, steady cadence at a hard but sustainable effort.' }),
  C({ id: 'air-bike', name: 'Air bike (if tolerated)', region: 'full', loadType: 'cardio', groups: ['amrap-cardio'], increment: 0,
    instructions: 'Push and pull the handles with smooth leg drive. Use only if comfortable for your knees.', caution: 'Use only if tolerated.' }),
  C({ id: 'seated-skierg', name: 'Seated SkiErg', region: 'upper', loadType: 'cardio', groups: ['amrap-cardio'], increment: 0,
    instructions: 'Seated in front of the SkiErg, pull handles down with arms and a crunch of the torso, return tall. Track calories on the monitor.' }),
  C({ id: 'seated-battle-ropes', name: 'Seated battle ropes', region: 'upper', loadType: 'cardio', groups: ['amrap-cardio'], increment: 0,
    instructions: 'Sit on a box, brace, make alternating waves with the ropes at a steady rhythm.' }),
  C({ id: 'arm-ergometer', name: 'Arm ergometer', region: 'upper', loadType: 'cardio', groups: ['amrap-cardio'], increment: 0,
    instructions: 'Seated arm crank at a hard steady pace.' }),
  C({ id: 'push-up', name: 'Push-up', region: 'upper', loadType: 'bodyweight', groups: ['amrap-upper'], increment: 0,
    instructions: 'Hands under shoulders, body in a straight line, lower chest to the floor, press up. Elevate hands to make it easier.' }),
  C({ id: 'incline-push-up', name: 'Incline push-up', region: 'upper', loadType: 'bodyweight', groups: ['amrap-upper'], increment: 0,
    instructions: 'Push-up with hands on a bench or bar.' }),
  C({ id: 'inverted-row', name: 'Inverted row', region: 'upper', loadType: 'bodyweight', groups: ['amrap-upper'], increment: 0,
    instructions: 'Under a bar in a rack or Smith machine, body straight, pull chest to the bar, lower slowly. Raise the bar to make it easier.' }),
  C({ id: 'dead-bug', name: 'Dead bug', uses: ['conditioning', 'mobility'], region: 'core', loadType: 'bodyweight', groups: ['amrap-core', 'core'], increment: 0,
    instructions: 'On your back, arms up, knees at 90°. Press the lower back gently into the floor. Extend opposite arm and leg slowly, return, alternate.' }),
  C({ id: 'swiss-ball-crunch', name: 'Swiss ball crunch', region: 'core', loadType: 'bodyweight', groups: ['amrap-core'], increment: 0,
    instructions: 'Lower back supported on the ball, feet planted. Curl the ribs toward the pelvis, lower slowly.' }),
  C({ id: 'plank', name: 'Plank', region: 'core', loadType: 'timed', groups: ['amrap-core'], increment: 0,
    instructions: 'Forearms under shoulders, body straight, glutes and abs tight. Knees-down version is fine.' }),
  C({ id: 'side-plank', name: 'Side plank', region: 'core', loadType: 'timed', groups: ['amrap-core'], increment: 0,
    instructions: 'Forearm under shoulder, hips lifted in line. Knees-down version is fine.' }),
  C({ id: 'bird-dog', name: 'Bird dog', uses: ['conditioning', 'mobility'], region: 'core', loadType: 'bodyweight', groups: ['amrap-core', 'core'], increment: 0,
    instructions: 'On hands and knees, extend opposite arm and leg without rotating the hips, return, alternate.' }),
  // ---------------- Mobility & rehab ----------------
  M({ id: 'short-foot', name: 'Short-foot arch activation', region: 'lower', loadType: 'timed', groups: ['feet'], increment: 0,
    instructions: 'Seated or standing, keep toes relaxed and draw the ball of the foot toward the heel to lift the arch. Hold, breathe.' }),
  M({ id: 'toe-yoga', name: 'Toe yoga', region: 'lower', loadType: 'bodyweight', groups: ['feet'], increment: 0,
    instructions: 'Lift the big toe while pressing the others down, then reverse. Slow and controlled.' }),
  M({ id: 'knee-to-wall', name: 'Knee-to-wall ankle mobility', region: 'lower', loadType: 'bodyweight', groups: ['feet'], increment: 0,
    instructions: 'Facing a wall, front foot a few cm away. Drive the knee toward the wall over the 2nd–3rd toe, keeping the heel down and arch lifted.' }),
  M({ id: 'heel-slide', name: 'Heel slides', region: 'lower', loadType: 'bodyweight', groups: ['knee-rehab'], increment: 0,
    instructions: 'Lying on your back, slide the heel toward you to bend the knee within a comfortable range, then slide out to straighten.' }),
  M({ id: 'straight-leg-raise', name: 'Straight-leg raise', region: 'lower', loadType: 'bodyweight', groups: ['knee-rehab'], increment: 0,
    instructions: 'Lying down, other knee bent. Tighten the quad on the straight leg, lift to the height of the other knee, lower slowly.' }),
  M({ id: 'side-lying-hip-abduction', name: 'Side-lying hip abduction', region: 'lower', loadType: 'bodyweight', groups: ['knee-rehab', 'hips'], increment: 0,
    instructions: 'Lying on your side, top leg straight and slightly behind. Lift with the heel leading, toes forward. Lower slowly.' }),
  M({ id: 'supported-calf-raise', name: 'Supported calf raise', region: 'lower', loadType: 'bodyweight', groups: ['knee-rehab', 'feet'], increment: 0,
    instructions: 'Hands on a wall, rise onto the balls of both feet keeping the ankles from rolling out, lower slowly.' }),
  M({ id: 'clamshell', name: 'Clamshell', region: 'lower', loadType: 'bodyweight', groups: ['knee-rehab', 'hips'], increment: 0,
    instructions: 'Side-lying, knees bent, feet together. Open the top knee without rolling the pelvis back.' }),
  M({ id: 'hip-flexor-stretch', name: 'Standing hip-flexor stretch', region: 'lower', loadType: 'timed', groups: ['hips'], increment: 0,
    instructions: 'Staggered stance, tuck the pelvis under (posterior tilt) and squeeze the back glute until you feel a stretch at the front of the hip. No lunge needed.' }),
  M({ id: 'hip-rotations', name: 'Gentle hip rotations', region: 'lower', loadType: 'bodyweight', groups: ['hips'], increment: 0,
    instructions: 'Standing with support, lift a knee and draw slow controlled circles with the hip. Small, comfortable range.' }),
  M({ id: 'posterior-pelvic-tilt', name: 'Posterior pelvic tilt', region: 'core', loadType: 'bodyweight', groups: ['hips', 'core'], increment: 0,
    instructions: 'Lying on your back, knees bent. Gently flatten the lower back by tilting the pelvis, hold briefly, release.' }),
  M({ id: 'chin-tuck', name: 'Chin tucks', region: 'upper', loadType: 'bodyweight', groups: ['posture'], increment: 0,
    instructions: 'Sitting or standing tall, glide the chin straight back (double-chin) without tilting. Hold, release.' }),
  M({ id: 'wall-angel', name: 'Wall angels', region: 'upper', loadType: 'bodyweight', groups: ['posture'], increment: 0,
    instructions: 'Back against a wall, ribs down. Slide arms up and down the wall keeping contact as able.' }),
  M({ id: 'thoracic-extension', name: 'Thoracic extensions', region: 'upper', loadType: 'bodyweight', groups: ['posture'], increment: 0,
    instructions: 'Over a foam roller or chair back at mid-back, hands supporting the head, gently extend over it, return.' }),
  M({ id: 'open-book', name: 'Open-book rotations', region: 'upper', loadType: 'bodyweight', groups: ['posture'], increment: 0,
    instructions: 'Side-lying, knees bent together, arms forward. Open the top arm across, rotating through the upper back, follow with your eyes.' }),
  M({ id: 'doorway-chest-stretch', name: 'Doorway chest stretch', region: 'upper', loadType: 'timed', groups: ['posture'], increment: 0,
    instructions: 'Forearm on the door frame at shoulder height, step through gently until a stretch is felt across the chest.' }),
  M({ id: 'cat-cow', name: 'Cat–cow', region: 'core', loadType: 'bodyweight', groups: ['posture', 'hips'], increment: 0,
    instructions: 'On hands and knees, alternate rounding and arching the spine slowly.' }),
  M({ id: 'ankle-circles', name: 'Ankle circles', region: 'lower', loadType: 'bodyweight', groups: ['feet'], increment: 0,
    instructions: 'Slow circles in each direction.' }),
];

const te = (exerciseId: string, sets: number, repMin: number, repMax: number, rest: number, lower = false) => ({
  exerciseId, sets, repMin, repMax, rest, rirMin: 2, rirMax: lower ? 4 : 2,
});

const now = 0;
export const TEMPLATES: WorkoutTemplate[] = [
  { id: 'A', short: 'A', name: 'Full Body A', focus: 'RDL · quads · posterior chain · chest · back · shoulders', amrapId: 'amrap-mon', targetMin: 45, updatedAt: now,
    exercises: [
      te('romanian-deadlift', 3, 8, 10, 120, true),
      te('incline-bench-press', 3, 8, 10, 90),
      te('wide-grip-lat-pulldown', 3, 8, 10, 90),
      te('goblet-squat-box', 3, 8, 10, 90, true),
      te('db-lateral-raise', 3, 10, 12, 60),
    ] },
  { id: 'B', short: 'B', name: 'Full Body B', focus: 'Deadlift · posterior chain · shoulders · back · arms', amrapId: 'amrap-wed', targetMin: 45, updatedAt: now,
    exercises: [
      te('conventional-deadlift', 3, 5, 6, 150, true),
      te('military-press', 3, 6, 8, 120),
      te('chest-supported-row', 3, 8, 10, 90),
      te('standing-cable-fly', 3, 10, 12, 60),
      te('db-hammer-curl', 3, 8, 10, 60),
    ] },
  { id: 'C', short: 'C', name: 'Full Body C', focus: 'Quads · hamstrings · chest · back · shoulders', amrapId: 'amrap-fri', targetMin: 45, updatedAt: now,
    exercises: [
      te('db-bench-press', 3, 6, 8, 120),
      te('close-grip-cable-row', 3, 6, 8, 120),
      te('seated-leg-extension', 3, 10, 12, 90, true),
      te('lying-leg-curl', 3, 10, 12, 90, true),
      te('cable-lateral-raise', 3, 10, 12, 60),
    ] },
];

export const AMRAPS: AmrapTemplate[] = [
  { id: 'amrap-mon', name: 'Monday AMRAP', durationSec: 900, updatedAt: now, items: [
    { exerciseId: 'stationary-bike', target: 45, unit: 'sec' },
    { exerciseId: 'db-hammer-curl', target: 12, unit: 'reps' },
    { exerciseId: 'push-up', target: 10, unit: 'reps' },
    { exerciseId: 'dead-bug', target: 10, unit: 'reps_each' },
  ] },
  { id: 'amrap-wed', name: 'Wednesday AMRAP', durationSec: 900, updatedAt: now, items: [
    { exerciseId: 'seated-skierg', target: 10, unit: 'cal' },
    { exerciseId: 'db-skull-crusher', target: 12, unit: 'reps' },
    { exerciseId: 'inverted-row', target: 10, unit: 'reps' },
    { exerciseId: 'swiss-ball-crunch', target: 15, unit: 'reps' },
  ] },
  { id: 'amrap-fri', name: 'Friday AMRAP', durationSec: 900, updatedAt: now, items: [
    { exerciseId: 'stationary-bike', target: 45, unit: 'sec' },
    { exerciseId: 'seated-battle-ropes', target: 30, unit: 'sec' },
    { exerciseId: 'ez-bar-curl', target: 12, unit: 'reps' },
    { exerciseId: 'plank', target: 30, unit: 'sec' },
  ] },
];

const p = (exerciseId: string, o: Partial<Omit<import('./types').Prescription, 'exerciseId'>>) => ({
  exerciseId, sets: 1, perSide: false, ...o,
});
const FEET = { name: 'Feet & ankles', targetMin: 3, items: [
  p('short-foot', { durationSec: 30, perSide: true }),
  p('toe-yoga', { reps: 10, perSide: true }),
  p('knee-to-wall', { reps: 10, perSide: true }),
] };
const KNEE = { name: 'Knee rehabilitation', targetMin: 7, items: [
  p('quad-isometric', { reps: 10, holdSec: 5, perSide: true }),
  p('heel-slide', { reps: 10, perSide: true }),
  p('straight-leg-raise', { reps: 10, perSide: true }),
  p('side-lying-hip-abduction', { reps: 12, perSide: true }),
  p('supported-calf-raise', { reps: 15 }),
] };
const HIPS = { name: 'Hips & pelvis', targetMin: 5, items: [
  p('hip-flexor-stretch', { durationSec: 45, perSide: true }),
  p('hip-rotations', { reps: 10, perSide: true }),
  p('glute-bridge', { reps: 15 }),
  p('dead-bug', { reps: 8, perSide: true }),
  p('posterior-pelvic-tilt', { reps: 10 }),
] };
const POSTURE = { name: 'Upper body & posture', targetMin: 5, items: [
  p('chin-tuck', { reps: 10, holdSec: 5 }),
  p('wall-angel', { reps: 10 }),
  p('thoracic-extension', { reps: 10 }),
  p('open-book', { reps: 6, perSide: true }),
  p('doorway-chest-stretch', { durationSec: 30, perSide: true }),
] };

export const ROUTINES: MobilityRoutine[] = [
  { id: 'rehab-full', name: 'Evening Mobility + Knee Rehab', kind: 'rehab', updatedAt: now, blocks: [FEET, KNEE, HIPS, POSTURE] },
  { id: 'mobility', name: 'Evening Mobility', kind: 'mobility', updatedAt: now, blocks: [FEET, HIPS, POSTURE] },
  { id: 'gentle', name: 'Gentle Mobility', kind: 'gentle', updatedAt: now, blocks: [
    { name: 'Feet & ankles', targetMin: 3, items: [p('short-foot', { durationSec: 30, perSide: true }), p('ankle-circles', { reps: 10, perSide: true })] },
    { name: 'Knees & hips', targetMin: 4, items: [p('heel-slide', { reps: 10, perSide: true }), p('quad-isometric', { reps: 8, holdSec: 5, perSide: true }), p('glute-bridge', { reps: 10 })] },
    { name: 'Spine & posture', targetMin: 4, items: [p('cat-cow', { reps: 8 }), p('chin-tuck', { reps: 8, holdSec: 5 }), p('open-book', { reps: 5, perSide: true })] },
  ] },
];

export const DEFAULT_GOALS = [
  'Increase strength',
  'Build and maintain lean muscle',
  'Reduce body fat',
  'Improve cardiovascular fitness',
  'Improve lower-body strength',
  'Improve knee function and stability',
  'Improve mobility and posture',
  'Maintain long-term physical health',
];

/** Generic list offered as quick-picks; nothing is selected until the user chooses on-device. */
export const CONSIDERATION_OPTIONS = [
  'Knee osteoarthritis (left)',
  'Knee osteoarthritis (right)',
  'Meniscus injury (left)',
  'Meniscus injury (right)',
  'Knee valgus',
  'Flat feet',
  'Anterior pelvic tilt',
  'Forward head posture',
  'Lower-back sensitivity',
  'Shoulder sensitivity',
];

export function defaultSettings(): Settings {
  return {
    id: 'main',
    profile: { name: '', goals: [...DEFAULT_GOALS], considerations: [] },
    theme: 'dark',
    sound: true,
    vibration: true,
    schedule: {
      1: { day: 'A', evening: 'rehab-full' },
      2: { day: 'zone2', evening: 'mobility' },
      3: { day: 'B', evening: 'rehab-full' },
      4: { day: 'rest', evening: 'mobility' },
      5: { day: 'C', evening: 'rehab-full' },
      6: { day: 'zone2', evening: 'mobility' },
      0: { day: 'rest', evening: 'gentle' },
    },
    hrZone2Min: null,
    hrZone2Max: null,
    zone2TargetMin: 30,
    zone2WeeklyTargetMin: 60,
    eveningReminderTime: '19:30',
    remindersOn: true,
    onboarded: false,
    seedVersion: SEED_VERSION,
    updatedAt: Date.now(),
  };
}
