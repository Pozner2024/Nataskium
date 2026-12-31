from pathlib import Path
OUTPUT_DIR = Path(__file__).resolve().parent
import bpy
scene=bpy.context.scene
scene.render.engine='BLENDER_EEVEE'
scene.camera.data.dof.aperture_fstop=1.15
# Keep the equipment recessed into the shot rather than a glaring neon trace.
m=bpy.data.materials['Oscilloscope trace']
p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Emission Color'].default_value=(.042,.26,.115,1);p.inputs['Base Color'].default_value=(.024,.19,.085,1);p.inputs['Emission Strength'].default_value=.30
scene.render.image_settings.file_format='PNG';scene.render.filepath=str(OUTPUT_DIR / 'lab-v2.png')
bpy.ops.render.render(write_still=True)
