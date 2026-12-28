-- Seed 116 Curated Exercises across all 12 REPLOG Categories (user_id = NULL)

insert into public.exercises (user_id, name, primary_muscle, secondary_muscles, equipment, exercise_type, is_compound, instructions)
values
  -- Chest (11)
  (null, 'Barbell Bench Press', 'Chest', array['Triceps','Shoulders'], 'Barbell', 'strength', true, 'Retract shoulder blades, grip slightly wider than shoulders, lower bar to mid-chest under control, press up symmetrically.'),
  (null, 'Incline Barbell Bench Press', 'Chest', array['Shoulders','Triceps'], 'Barbell', 'strength', true, 'Set bench to 30 degrees. Lower bar toward upper chest with elbows tucked ~45 degrees and press upward.'),
  (null, 'Dumbbell Bench Press', 'Chest', array['Triceps','Shoulders'], 'Dumbbell', 'strength', true, 'Press dumbbells from chest level until arms extend without locking forcefully; maintain stable shoulder retraction.'),
  (null, 'Incline Dumbbell Press', 'Chest', array['Shoulders','Triceps'], 'Dumbbell', 'strength', true, 'On a 30-degree incline bench, lower dumbbells to upper-chest line and press up in a slight arc.'),
  (null, 'Decline Barbell Bench Press', 'Chest', array['Triceps','Shoulders'], 'Barbell', 'strength', true, 'Secure legs on decline bench, lower bar to lower chest, press smoothly.'),
  (null, 'Chest Dip', 'Chest', array['Triceps','Shoulders'], 'Bodyweight', 'bodyweight', true, 'Lean torso slightly forward, flare elbows subtly, lower until upper arms are parallel to floor, press back up.'),
  (null, 'Push-Up', 'Chest', array['Triceps','Shoulders','Abs'], 'Bodyweight', 'bodyweight', true, 'Keep body rigid from head to heels, lower chest just above floor, drive hands through ground.'),
  (null, 'Cable Chest Fly', 'Chest', array['Shoulders'], 'Cable', 'strength', false, 'Step forward with soft elbow bend, bring handles together across midline squeezing pecs.'),
  (null, 'Low-to-High Cable Fly', 'Chest', array['Shoulders'], 'Cable', 'strength', false, 'Set pulleys low, sweep arms upward and inward toward upper chest level.'),
  (null, 'Pec Deck Machine Fly', 'Chest', array['Shoulders'], 'Machine', 'strength', false, 'Keep chest lifted against pad, sweep arms inward without shrugging shoulders.'),
  (null, 'Machine Chest Press', 'Chest', array['Triceps','Shoulders'], 'Machine', 'strength', true, 'Adjust seat so handles align with mid-chest; press smoothly and control the eccentric.'),

  -- Back (13)
  (null, 'Barbell Deadlift', 'Back', array['Hamstrings','Glutes','Forearms'], 'Barbell', 'strength', true, 'Set bar over mid-foot, brace core hard, push floor away while keeping bar close to shins and thighs.'),
  (null, 'Barbell Bent-Over Row', 'Back', array['Biceps','Forearms','Shoulders'], 'Barbell', 'strength', true, 'Hinge torso ~45 degrees with flat back, pull bar toward lower ribs/navel, squeeze lats and mid-back.'),
  (null, 'Pendlay Row', 'Back', array['Biceps','Forearms','Shoulders'], 'Barbell', 'strength', true, 'Hinge parallel to floor, pull explosively from dead stop on floor to lower chest, return to floor each rep.'),
  (null, 'Pull-Up', 'Back', array['Biceps','Forearms'], 'Bodyweight', 'bodyweight', true, 'Grip bar wider than shoulders, pull chest toward bar by driving elbows down and back.'),
  (null, 'Chin-Up', 'Back', array['Biceps','Forearms'], 'Bodyweight', 'bodyweight', true, 'Use supinated shoulder-width grip, pull chin above bar with full scapular depression.'),
  (null, 'Lat Pulldown', 'Back', array['Biceps','Forearms'], 'Cable', 'strength', true, 'Lock thighs under pad, pull bar to upper chest while keeping torso tall.'),
  (null, 'Neutral-Grip Lat Pulldown', 'Back', array['Biceps','Forearms'], 'Cable', 'strength', true, 'Use parallel attachment, drive elbows straight down toward hips for strong lat stretch and contraction.'),
  (null, 'Seated Cable Row', 'Back', array['Biceps','Forearms'], 'Cable', 'strength', true, 'Keep torso upright with slight natural arch, pull handle to lower abdomen and pause briefly.'),
  (null, 'One-Arm Dumbbell Row', 'Back', array['Biceps','Forearms'], 'Dumbbell', 'strength', true, 'Brace hand and knee on bench, pull dumbbell toward hip rather than straight up to shoulder.'),
  (null, 'Chest-Supported T-Bar Row', 'Back', array['Biceps','Shoulders'], 'Machine', 'strength', true, 'Rest chest firmly on pad, pull handles back focusing on scapular retraction.'),
  (null, 'Meadows Row', 'Back', array['Biceps','Forearms'], 'Barbell', 'strength', true, 'Stand perpendicular to landmine sleeve, pull weight up toward hip with high elbow.'),
  (null, 'Straight-Arm Cable Pulldown', 'Back', array['Abs','Triceps'], 'Cable', 'strength', false, 'With slight elbow bend, sweep bar down to thighs using lats while keeping core braced.'),
  (null, 'Rack Pull', 'Back', array['Glutes','Hamstrings','Forearms'], 'Barbell', 'strength', true, 'Pull barbell from pins just below or at knee height, locking hips out tall without hyperextending.'),

  -- Shoulders (12)
  (null, 'Overhead Barbell Press', 'Shoulders', array['Triceps','Abs'], 'Barbell', 'strength', true, 'Brace glutes and abs, press bar vertically past face, lock out directly overhead.'),
  (null, 'Seated Dumbbell Shoulder Press', 'Shoulders', array['Triceps'], 'Dumbbell', 'strength', true, 'Set bench upright, press dumbbells smoothly from ear height to overhead.'),
  (null, 'Arnold Press', 'Shoulders', array['Triceps'], 'Dumbbell', 'strength', true, 'Start with palms facing chest, rotate wrists outward as you press dumbbells overhead.'),
  (null, 'Dumbbell Lateral Raise', 'Shoulders', array['Forearms'], 'Dumbbell', 'strength', false, 'Raise dumbbells out to sides in scapular plane to shoulder height with soft elbow bend.'),
  (null, 'Cable Lateral Raise', 'Shoulders', array['Forearms'], 'Cable', 'strength', false, 'Set pulley at wrist height, sweep arm outward across body for continuous tension on lateral delts.'),
  (null, 'Machine Lateral Raise', 'Shoulders', array['Forearms'], 'Machine', 'strength', false, 'Drive upper arms against pads up to shoulder level without swinging torso.'),
  (null, 'Face Pull', 'Shoulders', array['Back'], 'Cable', 'strength', false, 'Pull rope toward forehead/ears while externally rotating shoulders so hands finish beside head.'),
  (null, 'Reverse Pec Deck Fly', 'Shoulders', array['Back'], 'Machine', 'strength', false, 'Sweep handles backward using rear delts without slamming weight stack.'),
  (null, 'Bent-Over Dumbbell Rear Delt Fly', 'Shoulders', array['Back'], 'Dumbbell', 'strength', false, 'Hinge forward with flat back, raise dumbbells wide to work posterior deltoids.'),
  (null, 'Landmine Single-Arm Press', 'Shoulders', array['Chest','Triceps','Abs'], 'Barbell', 'strength', true, 'Stagger stance, press barbell upward and forward at an incline angle.'),
  (null, 'Barbell Upright Row', 'Shoulders', array['Biceps','Forearms'], 'Barbell', 'strength', true, 'Use wide comfortable grip, pull elbows up to shoulder height without pinching.'),
  (null, 'Barbell Shrug', 'Shoulders', array['Forearms'], 'Barbell', 'strength', false, 'Elevate shoulders straight toward ears, pause 1 second at top, lower slowly.'),

  -- Biceps (9)
  (null, 'Barbell Bicep Curl', 'Biceps', array['Forearms'], 'Barbell', 'strength', false, 'Keep elbows pinned beside ribs, curl bar up smoothly without swinging lower back.'),
  (null, 'EZ-Bar Curl', 'Biceps', array['Forearms'], 'Barbell', 'strength', false, 'Grip angled EZ-bar comfortably, curl with strict elbow alignment and slow eccentric.'),
  (null, 'Incline Dumbbell Curl', 'Biceps', array['Forearms'], 'Dumbbell', 'strength', false, 'Lie back on 45-degree incline bench, let arms hang behind torso for deep long-head stretch.'),
  (null, 'Hammer Curl', 'Biceps', array['Forearms'], 'Dumbbell', 'strength', false, 'Hold dumbbells with neutral palms-in grip, curl smoothly to target biceps and brachialis.'),
  (null, 'Dumbbell Preacher Curl', 'Biceps', array['Forearms'], 'Dumbbell', 'strength', false, 'Rest upper arm firmly on preacher pad, lower under full control without bouncing bottom.'),
  (null, 'EZ-Bar Preacher Curl', 'Biceps', array['Forearms'], 'Barbell', 'strength', false, 'Support triceps on preacher bench, curl EZ-bar up while keeping wrists neutral.'),
  (null, 'Cable Rope Hammer Curl', 'Biceps', array['Forearms'], 'Cable', 'strength', false, 'Attach rope to low pulley, curl keeping elbows stationary and squeeze forearms/biceps.'),
  (null, 'Bayesian Cable Curl', 'Biceps', array['Forearms'], 'Cable', 'strength', false, 'Step forward of low pulley so arm extends behind torso, curl forward for constant stretch tension.'),
  (null, 'Concentration Curl', 'Biceps', array['Forearms'], 'Dumbbell', 'strength', false, 'Brace elbow against inner thigh while seated, curl dumbbell with full supination at top.'),

  -- Triceps (9)
  (null, 'Close-Grip Bench Press', 'Triceps', array['Chest','Shoulders'], 'Barbell', 'strength', true, 'Grip bar at shoulder width, keep elbows tucked close to torso while lowering and pressing.'),
  (null, 'Cable Tricep Pushdown (Rope)', 'Triceps', array['Shoulders'], 'Cable', 'strength', false, 'Lock elbows at sides, press rope down and spread ends apart at bottom lockout.'),
  (null, 'Cable Tricep Pushdown (Straight Bar)', 'Triceps', array['Forearms'], 'Cable', 'strength', false, 'Keep upper arms vertical, extend elbows completely with straight bar attachment.'),
  (null, 'Overhead Cable Tricep Extension', 'Triceps', array['Abs'], 'Cable', 'strength', false, 'Face away from pulley, lean forward slightly, extend rope overhead from deep tricep stretch.'),
  (null, 'EZ-Bar Skull Crusher', 'Triceps', array['Forearms'], 'Barbell', 'strength', false, 'Lower bar slightly behind forehead for long-head stretch, extend elbows smoothly.'),
  (null, 'Single-Arm Overhead Dumbbell Extension', 'Triceps', array['Shoulders'], 'Dumbbell', 'strength', false, 'Keep upper arm vertical beside ear, lower dumbbell behind head and extend fully.'),
  (null, 'Weighted Tricep Dip', 'Triceps', array['Chest','Shoulders'], 'Bodyweight', 'bodyweight', true, 'Keep torso upright and elbows close to sides, lower to 90 degrees and drive back up.'),
  (null, 'Diamond Push-Up', 'Triceps', array['Chest','Shoulders'], 'Bodyweight', 'bodyweight', true, 'Place hands close under chest forming a triangle, keep elbows tucked as you lower.'),
  (null, 'Dumbbell Tricep Kickback', 'Triceps', array['Shoulders'], 'Dumbbell', 'strength', false, 'Hinge torso, keep upper arm parallel to floor, extend forearm straight back.'),

  -- Quads (12)
  (null, 'Barbell Back Squat', 'Quads', array['Glutes','Hamstrings','Abs'], 'Barbell', 'strength', true, 'Brace core, sit hips down and back keeping knees tracking over toes, drive up powerfully.'),
  (null, 'Barbell Front Squat', 'Quads', array['Glutes','Abs','Back'], 'Barbell', 'strength', true, 'Keep elbows high in front rack, descend upright with deep knee flexion.'),
  (null, 'Hack Squat Machine', 'Quads', array['Glutes','Calves'], 'Machine', 'strength', true, 'Place feet low-to-mid on sled, descend into deep knee flexion keeping back glued to pad.'),
  (null, '45-Degree Leg Press', 'Quads', array['Glutes','Hamstrings'], 'Machine', 'strength', true, 'Lower sled under control without letting lower back round off seat; press through full foot.'),
  (null, 'Bulgarian Split Squat', 'Quads', array['Glutes','Hamstrings'], 'Dumbbell', 'strength', true, 'Elevate rear foot on bench, lower front knee over midfoot, drive up through front foot.'),
  (null, 'Walking Dumbbell Lunge', 'Quads', array['Glutes','Hamstrings'], 'Dumbbell', 'strength', true, 'Take controlled strides, lower back knee softly toward floor, push into next step.'),
  (null, 'Goblet Squat', 'Quads', array['Glutes','Abs'], 'Dumbbell', 'strength', true, 'Hold dumbbell or kettlebell at chest, sit straight down between knees with upright torso.'),
  (null, 'Leg Extension Machine', 'Quads', array['Calves'], 'Machine', 'strength', false, 'Align knee joint with machine pivot, extend shins smoothly and pause briefly at top.'),
  (null, 'Pendulum Squat', 'Quads', array['Glutes'], 'Machine', 'strength', true, 'Lean back into shoulder pads, achieve maximum controlled knee travel and drive smoothly.'),
  (null, 'Smith Machine Squat', 'Quads', array['Glutes'], 'Machine', 'strength', true, 'Position feet slightly ahead of bar line for upright quad-biased squat mechanics.'),
  (null, 'Step-Up', 'Quads', array['Glutes'], 'Dumbbell', 'strength', true, 'Step onto knee-high box driving strictly through elevated leg without pushing off rear toes.'),
  (null, 'Sissy Squat', 'Quads', array['Abs'], 'Bodyweight', 'bodyweight', false, 'Support balance lightly, push knees far forward while leaning torso back in straight line.'),

  -- Hamstrings (9)
  (null, 'Romanian Deadlift (Barbell)', 'Hamstrings', array['Glutes','Back','Forearms'], 'Barbell', 'strength', true, 'Soft knee bend, push hips straight back keeping bar against thighs until deep hamstring stretch.'),
  (null, 'Dumbbell Romanian Deadlift', 'Hamstrings', array['Glutes','Back'], 'Dumbbell', 'strength', true, 'Hinge hips backward with dumbbells gliding down front of shins; drive hips forward cleanly.'),
  (null, 'Stiff-Legged Deadlift', 'Hamstrings', array['Glutes','Back'], 'Barbell', 'strength', true, 'Pull from floor or deficit with minimal knee bend, emphasizing long hamstring tension.'),
  (null, 'Lying Leg Curl', 'Hamstrings', array['Calves'], 'Machine', 'strength', false, 'Keep hips pressed into pad, curl heels toward glutes and lower slowly.'),
  (null, 'Seated Leg Curl', 'Hamstrings', array['Calves'], 'Machine', 'strength', false, 'Lock thigh pad snugly, flex knees fully for superior stretched-position hamstring stimulus.'),
  (null, 'Nordic Hamstring Curl', 'Hamstrings', array['Glutes','Calves'], 'Bodyweight', 'bodyweight', false, 'Anchor ankles securely, resist gravity slowly as torso lowers forward with hips extended.'),
  (null, 'Good Morning', 'Hamstrings', array['Glutes','Back'], 'Barbell', 'strength', true, 'Rest bar across upper back, hinge hips backward while maintaining neutral spine.'),
  (null, 'Single-Leg Dumbbell RDL', 'Hamstrings', array['Glutes','Abs'], 'Dumbbell', 'strength', true, 'Balance on working leg, hinge smoothly keeping hips square to floor.'),
  (null, 'Glute-Ham Raise', 'Hamstrings', array['Glutes','Back','Calves'], 'Bodyweight', 'bodyweight', true, 'Lower torso with straight hips, pull back up by flexing knees and engaging hamstrings.'),

  -- Glutes (9)
  (null, 'Barbell Hip Thrust', 'Glutes', array['Hamstrings','Quads'], 'Barbell', 'strength', true, 'Rest mid-scapulae on bench, drive heels down to full hip extension with ribs tucked.'),
  (null, 'Glute Bridge', 'Glutes', array['Hamstrings'], 'Barbell', 'strength', true, 'Lie flat on floor with knees bent, drive barbell up by squeezing glutes hard at top.'),
  (null, 'Cable Glute Kickback', 'Glutes', array['Hamstrings'], 'Cable', 'strength', false, 'Attach ankle cuff, kick leg backward and slightly outward without arching lower back.'),
  (null, 'Hip Abduction Machine', 'Glutes', array['Quads'], 'Machine', 'strength', false, 'Sit tall or lean slightly forward, push knees apart under control.'),
  (null, 'Sumo Deadlift', 'Glutes', array['Hamstrings','Quads','Back'], 'Barbell', 'strength', true, 'Take wide stance with toes angled out, wedge hips close to bar and stand up tall.'),
  (null, 'Reverse Lunge', 'Glutes', array['Quads','Hamstrings'], 'Dumbbell', 'strength', true, 'Step backward smoothly, lean torso slightly forward over front hip to load glute.'),
  (null, '45-Degree Back Extension (Glute Focus)', 'Glutes', array['Hamstrings','Back'], 'Bodyweight', 'bodyweight', true, 'Round upper back subtly and push hips into pad to emphasize glutes and hamstrings.'),
  (null, 'Kettlebell Swing', 'Glutes', array['Hamstrings','Back','Abs'], 'Kettlebell', 'strength', true, 'Snap hips explosively forward from hinge, letting kettlebell float to chest height.'),
  (null, 'Single-Leg Hip Thrust', 'Glutes', array['Hamstrings'], 'Bodyweight', 'bodyweight', true, 'Drive through planted heel on one leg, keeping pelvis level at lockout.'),

  -- Calves (6)
  (null, 'Standing Calf Raise', 'Calves', array['Hamstrings'], 'Machine', 'strength', false, 'Pause 2 seconds at deep bottom stretch, drive smoothly onto balls of feet and squeeze.'),
  (null, 'Seated Calf Raise', 'Calves', array['Forearms'], 'Machine', 'strength', false, 'With knees bent 90 degrees to target soleus, lower heels fully then raise cleanly.'),
  (null, 'Leg Press Calf Raise', 'Calves', array['Quads'], 'Machine', 'strength', false, 'Place balls of feet at bottom edge of sled, keep knees nearly straight and press through ankles.'),
  (null, 'Single-Leg Dumbbell Calf Raise', 'Calves', array['Forearms'], 'Dumbbell', 'strength', false, 'Stand on step edge holding dumbbell on working side; use full ankle range of motion.'),
  (null, 'Smith Machine Calf Raise', 'Calves', array['Quads'], 'Machine', 'strength', false, 'Stand on weight plate or block under Smith bar, control descent and pause at peak.'),
  (null, 'Tibialis Raise', 'Calves', array['Quads'], 'Bodyweight', 'bodyweight', false, 'Lean back against wall with heels forward, pull toes up toward shins.'),

  -- Abs (10)
  (null, 'Hanging Leg Raise', 'Abs', array['Forearms','Quads'], 'Bodyweight', 'bodyweight', false, 'Hang steadily, curl pelvis upward toward ribs rather than just swinging legs.'),
  (null, 'Cable Rope Crunch', 'Abs', array['Shoulders'], 'Cable', 'strength', false, 'Kneel facing pulley, lock hips stationary and flex spine downward using abs.'),
  (null, 'Ab Wheel Rollout', 'Abs', array['Shoulders','Back'], 'Bodyweight', 'bodyweight', true, 'Brace glutes and abs with posterior pelvic tilt, roll forward under control and pull back.'),
  (null, 'Decline Sit-Up', 'Abs', array['Quads'], 'Bodyweight', 'bodyweight', false, 'Control eccentric spine unrolling on decline bench without yanking neck.'),
  (null, 'Plank', 'Abs', array['Shoulders','Glutes'], 'Bodyweight', 'timed', false, 'Hold straight line from shoulders to heels while squeezing abs and glutes.'),
  (null, 'Side Plank', 'Abs', array['Shoulders','Glutes'], 'Bodyweight', 'timed', false, 'Stack feet or stagger, hold hips elevated with obliques engaged.'),
  (null, 'Cable Pallof Press', 'Abs', array['Shoulders'], 'Cable', 'strength', false, 'Stand sideways to cable, press handle straight out resisting torso rotation.'),
  (null, 'Weighted Russian Twist', 'Abs', array['Shoulders'], 'Dumbbell', 'strength', false, 'Rotate ribcage smoothly side-to-side while maintaining braced torso angle.'),
  (null, 'Captain''s Chair Knee Raise', 'Abs', array['Quads'], 'Bodyweight', 'bodyweight', false, 'Brace forearms on pads, curl knees past hip height with controlled tempo.'),
  (null, 'Dead Bug', 'Abs', array['Quads'], 'Bodyweight', 'bodyweight', false, 'Press lower back firmly into floor while extending opposite arm and leg slowly.'),

  -- Forearms (6)
  (null, 'Barbell Wrist Curl', 'Forearms', array['Biceps'], 'Barbell', 'strength', false, 'Rest forearms on bench palms up, lower bar to fingertips and curl wrists upward.'),
  (null, 'Reverse Barbell Wrist Curl', 'Forearms', array['Biceps'], 'Barbell', 'strength', false, 'Rest forearms palms down, extend wrists upward under smooth control.'),
  (null, 'Farmer''s Walk', 'Forearms', array['Back','Shoulders','Abs'], 'Dumbbell', 'strength', true, 'Pick up heavy dumbbells or handles, walk briskly with tall posture and tight grip.'),
  (null, 'Reverse EZ-Bar Curl', 'Forearms', array['Biceps'], 'Barbell', 'strength', false, 'Use pronated grip on EZ-bar, curl keeping wrists straight to build brachioradialis.'),
  (null, 'Dead Hang', 'Forearms', array['Back','Shoulders'], 'Bodyweight', 'timed', false, 'Hang from pull-up bar with active shoulders to build grip endurance and decompression.'),
  (null, 'Plate Pinch Hold', 'Forearms', array['Biceps'], 'Other', 'timed', false, 'Pinch two smooth weight plates together by fingers and hold upright for time.'),

  -- Cardio (10)
  (null, 'Incline Treadmill Walk', 'Cardio', array['Calves','Glutes','Quads'], 'Cardio Machine', 'cardio', true, 'Walk briskly at 8–12% incline without holding handrails for low-impact aerobic conditioning.'),
  (null, 'Outdoor / Treadmill Run', 'Cardio', array['Quads','Hamstrings','Calves'], 'Cardio Machine', 'cardio', true, 'Maintain relaxed upright cadence at target pace or heart rate zone.'),
  (null, 'Stationary Cycling', 'Cardio', array['Quads','Hamstrings','Calves'], 'Cardio Machine', 'cardio', true, 'Adjust saddle to slight knee bend at bottom stroke; pedal steady or in intervals.'),
  (null, 'Rowing Ergometer', 'Cardio', array['Back','Quads','Biceps'], 'Cardio Machine', 'cardio', true, 'Drive through legs first, hinge torso back slightly, then finish pull to lower ribs.'),
  (null, 'Assault / Air Bike', 'Cardio', array['Quads','Chest','Back','Shoulders'], 'Cardio Machine', 'cardio', true, 'Coordinate rhythmic push-pull arm action with steady leg drive for high output.'),
  (null, 'Stair Climber', 'Cardio', array['Glutes','Quads','Calves'], 'Cardio Machine', 'cardio', true, 'Take full deliberate steps upright without leaning weight on side rails.'),
  (null, 'Elliptical Trainer', 'Cardio', array['Quads','Glutes','Shoulders'], 'Cardio Machine', 'cardio', true, 'Keep heels flat on pedals and drive smoothly through handles.'),
  (null, 'Jump Rope', 'Cardio', array['Calves','Forearms','Shoulders'], 'Other', 'cardio', true, 'Bounce lightly on balls of feet using compact wrist rotations.'),
  (null, 'SkiErg', 'Cardio', array['Back','Triceps','Abs'], 'Cardio Machine', 'cardio', true, 'Pull handles downward using lats, abs, and crisp hip hinge.'),
  (null, 'Swimming Laps', 'Cardio', array['Back','Shoulders','Abs'], 'Bodyweight', 'cardio', true, 'Maintain streamlined body rotation and rhythmic breathing across laps.')
on conflict do nothing;
