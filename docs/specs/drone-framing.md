# Drone chase framing

The Chapter 2 live view starts with the existing DistanceCamera pose. Move the eye along the ray to the subject, keeping the original field of view, roll, aim and pad screen position when clear of terrain. Use the metric wingspan, aspect ratio and lens to keep the projected silhouette within about half the image width in level chase, allowing extra space for the rear wings and pusher propeller on long bodies. Allow room for long tails and banked wings. Lift long fuselages slightly in the chase frame to keep the tail visible. Keep the FPV above the flat pad and use a short near plane for the quad. Retain terrain clearance, correcting aim when rising terrain forces the camera higher.

Blend smoothly from the Reaper to the smaller payload after release. Frame each update from the current rig, with no accumulated camera state. Chapter 1 and impact shots bypass this adjustment. The shared workshop continues using inspectVehicle and the drone fleet’s inspection dimension.

Check banked trailing wingtips using simultaneous length and span offsets so a diving turn cannot crop the downhill wing. Exercise pad and chase projections for all six aircraft in portrait and landscape, the near plane, ground clearance, and the payload transition.

Status — verified locally with model projections and Chrome. Owner files — `src/render/camera/drone-framing.ts` and its tests.

## Changelog

- Use the exported aircraft vertices to check pad and chase silhouettes. Reserve space at the top for the mission readout and bottom for the angle slider. Keep the quad clear of the reticle during cruise.
