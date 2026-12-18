# Exterior evidence and art choices

Compared both workbook sheets, **Ground-to-ground** and **Visual references**, including their embedded pictures. Metric scale here sets the silhouette and framing. Gameplay uses an independent fictional upgrade curve. No reference photos, operational profiles or real guidance data are part of the game.

| Subject | What the references support | Art decision |
|---|---|---|
| Grad family | The [GICHD example](https://www.gichd.org/fileadmin/user_upload/Explosive_Ordnance_Guide_for_Ukraine__GICHD___Third_Edition.pdf#page=124) rounds to 2.73 × 0.122 m. [Other examples vary](https://aoav.org.uk/2021/what-is-a-grad/). See the [Hämeenlinna exhibit](https://commons.wikimedia.org/wiki/File:122_mm_raketti_H%C3%A4meenlinna_1.JPG) and [second angle](https://commons.wikimedia.org/wiki/File:122_mm_raketti_H%C3%A4meenlinna_2.JPG). | Use one intact slender body. “Katyusha” is too broad to establish a precise variant. |
| Tomahawk | [NAVAIR family dimensions](https://www.navair.navy.mil/product/Tomahawk) support a rounded 6.2 × 0.53 m and 2.6 m span. The [Block V photograph](https://www.navair.navy.mil/media/image/9021) is the primary visual reference. The workbook’s C and IV displays are older. | Fold wings on the pad, release the booster and make the plume smaller in cruise. Avoid treating the family dimensions as an exact Block V survey. |
| Khorramshahr | [CSIS](https://missilethreat.csis.org/missile/khorramshahr/) gives ranges consistent with 13.3 × 1.7 m. [Display imagery](https://commons.wikimedia.org/wiki/File:Khorramshahr_Missile_(cropped).jpg) shows a broad body. | Original public-display silhouette. The sheet does not identify a particular stage arrangement and reports differ. Keep it intact. |
| Sejjil | [CSIS](https://missilethreat.csis.org/missile/sejjil/) reports 17.6 m in the description and 18 m in the summary, 1.25 m across and two stages. The [joint exhibit](https://commons.wikimedia.org/wiki/File:Sejjil-2._two_stage_solid_propellant_ballistic_missile.jpg) contains multiple types. | Use the rounded 18 m length. One visible split. |
| RS-28 Sarmat | [CSIS](https://missilethreat.csis.org/missile/rs-28-sarmat/) lists 35.3 × 3 m and three stages. The workbook pictures are a scale model and an illustration. A [launch frame](https://commons.wikimedia.org/wiki/File:Sarmat-launch-still.jpg) provides only partial context. | Use a broad outline with two cosmetic splits. Surface features and seams are approximations. |

The Blender file uses original geometry and vertex colours. The accompanying raid aircraft use AH-64 and F-16 silhouettes with simplified detail. All timing, impact sizes and rewards are gameplay values.

## Tools from the supplied catalog

[Three.js](https://github.com/mrdoob/three.js) renders the GLB scenes. Blender runs headlessly to author them. Local [FFmpeg](https://github.com/FFmpeg/FFmpeg) encoded the introduction and gameplay previews. [Cinetic](https://github.com/Leonxlnx/cinetic) informed the motion-design review. [Physika](https://github.com/voyager-so/physika) was assessed for offline fracture. The game uses bounded, reusable damage geometry on the client. It ships no external simulation runtime or third-party video clips.
