/** Text of the installation guide, as agreed on staging. */

export const KIT = [
  ['Roller half A + half B', '15 pairs · 30 halves', "Print both halves from the roller's print files. Both halves must have matching dimensions, cable openings, end guides, wall thickness and cable-tie fittings."],
  ['Loose connector keys', '75 pcs', 'Each roller needs four keys along the join and one key at the centre hub. The complete print layouts already include all five keys.'],
  ['Roller closure ties', '30 pcs', 'Use metal ties that match the reference, with one tie in each 10 mm wide groove. Check that the band and locking head fit, and check for sharp edges. Each tie must be long enough to wrap around the shell and pass through its locking head. A 60 mm diameter shell measures about 189 mm around; add enough length for the head and the tail that passes through it.'],
  ['Stopper bracket A + bracket B', '2 pairs', "Print from the stopper's print files. Each bracket is 22 mm long along the cable, up to 30 mm wide and 10 mm deep, with L-shaped legs extending outward."],
  ['Rubber pads', '4 pcs', 'Buy a rubber strip 20 mm wide and 5 mm thick. Cut four pads, each 20 × 20 × 5 mm. Fit two pads per stopper into the 20.4 × 20.4 mm recesses.'],
  ['Stopper ties', '2 pcs', "Use one metal tie per stopper. Its band must fit the 6 mm wide channel, and its locking head must clear the raised guides. Check that it is long enough to wrap around the brackets with the rubber pads compressed. The metal band must not touch the cable's outer covering."],
  ['Rubber strip cutting allowance', '80 mm minimum', 'Each pad uses 20 mm of a 20 mm wide rubber strip. Allow extra rubber for cutting waste and test pads.'],
] as const;

export const TOOLS = [
  '3D printer, chosen filament and slicer software. Add print supports or a brim where needed.',
  'Caliper for measuring cable size, tape measure, ruler and marker.',
  'Deburring tool or fine file to remove rough edges, fine sandpaper and a cleaning cloth.',
  'Cutting mat and a tool for cutting rubber. Bring tools that can cut and smooth the selected metal ties.',
  'A tightening and cutting tool that works with the selected metal ties. Test how much to tighten them on the workbench. Wear gloves when handling metal bands and eye protection when cutting.',
  'Sample of the actual cable, spare ties, spare keys and spare rubber pads.',
];

export const SITE_PREPARATION = [
  'Confirm the installation location and identify the correct cable.',
  'Access equipment and personal protective equipment suitable for the site.',
  'Clean tray or parts bags to hold small keys and collect cut tie ends.',
  'Camera and inspection sheet to record part settings, fit, gaps and the completed installation.',
  'Agree on site access, the work team and the installation time with the cable or site owner.',
];

export const BEFORE = [
  ['Check the site and measure the cable.', "Record the cable's width and thickness, or its diameter if round. Check its outer covering, the available installation length, nearby obstacles and site access. Ask the cable owner to confirm that the planned roller and stopper arrangement is suitable for the cable."],
  ['Confirm the print settings.', "Record the roller dimensions, the 20 mm cable opening, wall thickness, end guide, drainage, cable-tie fittings and material. Use the stopper's print files. Check that the planned number of rollers fits the measured space, including all gaps and both stoppers."],
  ['Print a small fastening test piece first.', "Check that the connector keys, metal bands and locking heads fit. Check the band edges and make sure no metal touches the cable's outer covering. This test piece only checks how the halves fasten together. It does not check the cable opening, contact at the roller ends or the strength of a complete shell."],
  ['Print and clean all parts.', 'Use millimetres and print at 100% scale. Stand each roller half on its flat end and lay the keys flat. Stand each stopper bracket on the end that faces along the cable, so it prints 22 mm tall. Add supports under the projecting L-shaped legs. Remove supports, loose material and sharp edges. Check the raised guides, key sockets and rubber pad recesses.'],
  ['Cut the rubber pads and sort the small parts.', "Cut two 20 × 20 × 5 mm pads for each stopper and check that they fit inside the raised edges. Keep roller ties and stopper ties separate. Put each roller's five keys in a bag."],
  ['Test a complete assembly on the workbench.', "Use a sample of the actual cable and both stoppers. Check the cable opening and gaps, and agree on a method for tightening the ties gradually. Make sure the rollers turn freely, the stoppers grip, and the L-shaped legs overlap the roller ends enough to stop them sliding past. Check for marks on the cable's outer covering. This design does not specify tie tension or a pull-test load. Agree on the test settings with the responsible owner and record them."],
  ['Get ready for site work.', 'Before taking the kit to site, confirm the agreed access method, work team, tools, parts, cable protection and inspection sheet.'],
] as const;

export const STEPS: ReadonlyArray<readonly [title: string, ...text: string[]]> = [
  ['Identify and inspect the cable', "Check that you have the correct cable and location. Inspect the cable's outer covering and measure the cable again where the rollers will be fitted. Stop if the cable is damaged or the roller opening does not leave enough space around it. Place the roller halves and stopper brackets on opposite sides of the Fibre Cable, then join them together. The Fibre Cable stays in place; there is no need to cut it or disconnect it."],
  ['Position the first stopper', 'Place one rubber pad inside the raised edge of each bracket. Put the cable between the pads, with both L-shaped legs pointing toward the planned row of rollers. Fit one metal tie between the two rounded outer guides. Tighten it gradually using the method agreed during the workbench test. Keep checking that the pads stay in place and the cable is not damaged. The stopper has no built-in stop to prevent over-compression.'],
  ['Fit the roller halves and connector keys', 'Place the first shell half around the cable. Make sure the cable sits in the openings at both ends and in the middle. Fit four keys along the join and one key at the centre hub. Line up the second half with the keys and sockets, then close it gently. Keep the cable away from the join and keys.'],
  ['Secure the roller shell', 'Place one metal tie in each outer groove, using two ties per roller. Keep the locking heads clear of the groove walls and nearby parts. Thread and tighten the ties using the tie and tool instructions and the method agreed during the workbench test. Tighten both ties gradually and evenly without bending the shell. The keys line up the halves, and the ties hold them together.', 'Turn the roller by hand through one full turn. If it sticks, check the cable opening, rough edges, alignment and shell shape before continuing. Do not force a tight roller against the cable.'],
  ['Install the remaining rollers', 'Repeat until all 15 rollers are installed. You will use 75 keys and 30 roller ties in total. Use the gaps agreed during the workbench test, both between rollers and next to the first stopper. Check that each roller turns freely as you install it. Keep tie heads clear of nearby parts and structures.'],
  ['Fit the second stopper', 'Fit the second stopper at the other end, with its L-shaped legs pointing toward the last roller. Set the end gap agreed during the workbench test before tightening. Gently slide the row toward each stopper to check that the legs stop it from moving farther. At each end position, turn the rollers to check for rubbing.'],
  ['Finish and record', "Use the correct metal-tie tool to cut and smooth the tie ends, following the tie manufacturer's instructions. Check for sharp edges, protect the cable and collect all metal offcuts. Check every roller and stopper again. Record the number of parts, part settings, measured gaps and tightening method. Take photos of both ends and the full row of rollers."],
];

export const FINAL_CHECKS = [
  'All connector keys and fasteners are fitted. All 32 metal ties sit in their grooves or channels. Locking heads clear all moving parts, and no sharp tie ends are exposed.',
  'Every roller makes a full turn freely, without catching, squeezing the cable or rubbing the next roller.',
  'Both stoppers stay in the agreed positions, and their rubber pads stay in place. The cable has no visible flattening, cuts or marks on its outer covering.',
  'The stopper legs overlap the roller ends enough to stop the rollers sliding past. The rollers can still turn when the row slides against either stopper.',
  'Printed parts have no cracks, loose layers, sharp edges where they touch the cable, or leftover print supports. Any drainage holes are clear.',
  'Record photos, cable measurements, part settings, gaps and workbench test results. Agree with the owner on a follow-up inspection to check for loose parts, sliding, wear and weather damage.',
];

/** Steps of the assembly animations. Step 1 is the staging text; the others follow sections 03 and 04. */
export const ROLLER_STEPS = [
  ['Position the halves', 'Place the two shell halves around the cable. Check that the cable openings at both ends and in the middle are clear.'],
  ['Fit the connector keys', 'Fit four keys along the join and one key at the centre hub. Keep the cable away from the join and keys.'],
  ['Close the shell', 'Line up the second half with the keys and sockets, then close it gently.'],
  ['Place the metal ties', 'Place one metal tie in each outer groove. Keep the locking heads clear of the groove walls and nearby parts.'],
  ['Tighten both ties', 'Tighten both ties gradually and evenly without bending the shell. The keys line up the halves, and the ties hold them together.'],
  ['Check the rotation', 'Turn the roller by hand through one full turn. If it sticks, check the cable opening, rough edges, alignment and shell shape.'],
] as const;

export const STOPPER_STEPS = [
  ['Prepare the two brackets', 'Find brackets A and B. The raised edges hold the rubber pads in place. Point the L-shaped legs toward the rollers.'],
  ['Fit the rubber pads', 'Place one rubber pad inside the raised edge of each bracket.'],
  ['Place the cable', 'Put the cable between the pads, with both L-shaped legs pointing toward the planned row of rollers.'],
  ['Close the brackets', 'Line up both brackets and bring the pads onto the cable. Keep checking that the pads stay in place.'],
  ['Fit the metal tie', 'Fit one metal tie between the two rounded outer guides. Tighten it gradually using the method agreed during the workbench test.'],
  ['Check the grip', 'Check that the stopper stays in position, the pads stay in place and the cable is not damaged.'],
] as const;
