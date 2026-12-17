"""
unterwegs (Pathfinder 2E MMO-RPG) — Blender 5.1.2 Headless 3D Filigree Token Frame Renderer
Generates physically lit, transparent-background PNG fantasy token bezels:
  1. client/assets/frames/frame_normal.png   — Slender forged antique iron/pewter ring (minor_radius=0.044) with hairline matte bronze inner rim (minor_radius=0.015) & 4 subtle cardinal diamond notches
  2. client/assets/frames/frame_premium.png  — Delicate champagne antique gold filigree frame (minor_radius=0.042) with fine dark obsidian groove (0.028), hairline inner gold rim (0.014), 4 slender curved crescent/leaf filigree ornaments & subtle faceted moonstone-sapphire accents

Run with:
  blender --background --python scripts/blender-render-assets.py
"""
import math
import os
import bpy

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, "client", "assets", "frames")
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def setup_studio_world(scene):
    """Restrained dark-fantasy studio reflection dome so brushed metals stay rich and warm, never washed out."""
    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    nt = world.node_tree
    nt.nodes.clear()

    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.inputs["Rotation"].default_value = (0.45, 0.30, 0.75)

    grad = nt.nodes.new("ShaderNodeTexGradient")
    grad.gradient_type = "SPHERICAL"

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (0.05, 0.07, 0.11, 1.0)  # Deep obsidian-slate dark bounce
    e_mid = ramp.color_ramp.elements.new(0.48)
    e_mid.color = (0.20, 0.18, 0.16, 1.0)  # Warm bronze-tinted midtone reflection
    ramp.color_ramp.elements[1].position = 1.0
    ramp.color_ramp.elements[1].color = (0.58, 0.50, 0.38, 1.0)  # Soft warm champagne studio highlight

    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Strength"].default_value = 0.52

    out = nt.nodes.new("ShaderNodeOutputWorld")

    nt.links.new(tex_coord.outputs["Generated"], mapping.inputs["Vector"])
    nt.links.new(mapping.outputs["Vector"], grad.inputs["Vector"])
    nt.links.new(grad.outputs["Color"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])


def setup_camera_and_render(scene, res=512, ortho_scale=2.38):
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 64
    try:
        scene.cycles.use_denoising = True
    except Exception:
        scene.cycles.use_denoising = False

    scene.render.resolution_x = res
    scene.render.resolution_y = res
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.compression = 15

    # Refined Filmic/AgX tone mapping with subtle contrast for understated luxury metals
    try:
        scene.view_settings.view_transform = "AgX"
        scene.view_settings.look = "AgX - Punchy"
        scene.view_settings.exposure = 0.25
    except Exception:
        pass

    setup_studio_world(scene)

    # Orthographic top-down camera
    cam_data = bpy.data.cameras.new("Cam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = ortho_scale
    cam = bpy.data.objects.new("Cam", cam_data)
    scene.collection.objects.link(cam)
    cam.location = (0.0, 0.0, 5.0)
    cam.rotation_euler = (0.0, 0.0, 0.0)
    scene.camera = cam

    # Gallery-grade warm/cool studio softbox rig (matches token rimlight direction: warm top-left key, cool subtle lower-right rim)
    lights = [
        ("KeyWarm",    (-2.3,  2.3, 4.0), (1.00, 0.90, 0.72), 165.0, 2.5),
        ("RimCool",     (2.5, -2.0, 3.4), (0.58, 0.76, 1.00),  72.0, 2.8),
        ("FillWarm",    (0.4,  2.6, 4.6), (0.98, 0.86, 0.66),  65.0, 3.4),
        ("BottomKick", (-0.8, -2.6, 4.2), (0.85, 0.78, 0.64),  40.0, 3.2),
    ]
    for name, loc, col, energy, size in lights:
        ldata = bpy.data.lights.new(name, type="AREA")
        ldata.color = col
        ldata.energy = energy
        ldata.size = size
        lobj = bpy.data.objects.new(name, ldata)
        scene.collection.objects.link(lobj)
        lobj.location = loc
        lobj.rotation_euler = (
            math.atan2(loc[1], loc[2]),
            -math.atan2(loc[0], loc[2]),
            0.0,
        )


def make_metal_mat(
    name,
    base_color,
    metallic=0.90,
    roughness=0.28,
    bump_strength=0.025,
    bump_scale=42.0,
    emission=None,
    emission_strength=0.0,
    coat_weight=0.0,
    ior=1.5,
):
    mat = bpy.data.materials.new(name)
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "IOR" in bsdf.inputs:
        bsdf.inputs["IOR"].default_value = ior

    if coat_weight > 0.0 and "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat_weight
        if "Coat Roughness" in bsdf.inputs:
            bsdf.inputs["Coat Roughness"].default_value = 0.05

    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength

    if bump_strength > 0.0:
        tex_coord = nt.nodes.new("ShaderNodeTexCoord")
        noise = nt.nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = bump_scale
        noise.inputs["Detail"].default_value = 6.0
        noise.inputs["Roughness"].default_value = 0.55

        bump = nt.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = bump_strength
        bump.inputs["Distance"].default_value = 0.006

        nt.links.new(tex_coord.outputs["Object"], noise.inputs["Vector"])
        nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
        nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    return mat


def add_torus(major_r, minor_r, z, mat, scale_z=0.62, major_seg=160, minor_seg=36):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=major_r,
        minor_radius=minor_r,
        major_segments=major_seg,
        minor_segments=minor_seg,
        location=(0.0, 0.0, z),
    )
    obj = bpy.context.active_object
    obj.scale = (1.0, 1.0, scale_z)
    obj.data.materials.append(mat)
    bpy.ops.object.shade_smooth()
    return obj


def add_diamond_notch(angle, radius, z, length_tang, width_rad, height_z, mat):
    """Crisp, tiny fantasy diamond lozenge notch aligned tangentially to the ring."""
    x = math.cos(angle) * radius
    y = math.sin(angle) * radius
    bpy.ops.mesh.primitive_cone_add(
        vertices=4,
        radius1=1.0,
        radius2=0.20,
        depth=1.0,
        location=(x, y, z),
    )
    obj = bpy.context.active_object
    obj.rotation_euler = (0.0, 0.0, angle)
    obj.scale = (width_rad, length_tang, height_z)
    obj.data.materials.append(mat)
    return obj


def add_smooth_filigree_crescent(scene, angle, ring_radius, z, mat_gold):
    """
    Creates two sleek, continuous tapered 3D Bezier filigree crescent/leaf sweeps
    flowing symmetrically from each cardinal mount along the outer edge of the ring.
    """
    for side in (-1.0, 1.0):
        curve_data = bpy.data.curves.new(f"FiligreeLeaf_{angle:.2f}_{side}", type="CURVE")
        curve_data.dimensions = "3D"
        curve_data.resolution_u = 24
        curve_data.bevel_depth = 0.0155
        curve_data.bevel_resolution = 6
        curve_data.use_fill_caps = True

        spline = curve_data.splines.new("POLY")
        n_pts = 18
        spline.points.add(n_pts - 1)

        for idx in range(n_pts):
            t = idx / float(n_pts - 1)  # 0 at mount -> 1 at slender tapered tip
            da = side * (0.018 + t * 0.215)
            ang = angle + da
            # Graceful leaf-crescent arch swelling gently outward then sweeping smoothly back onto the rim
            arch = 0.036 * math.sin(t * math.pi) * (1.0 - 0.22 * t)
            r = ring_radius + 0.012 * (1.0 - t) + arch
            x = math.cos(ang) * r
            y = math.sin(ang) * r
            pz = z + 0.010 * math.sin(t * math.pi)
            spline.points[idx].co = (x, y, pz, 1.0)
            # Smoothly tapered radius: plump near base, needle-fine filigree tip!
            radius_profile = 0.22 + 0.92 * math.sin(math.pow(t, 0.65) * math.pi)
            if t < 0.12:
                radius_profile = max(radius_profile, 0.72)
            if t > 0.92:
                radius_profile *= (1.0 - t) / 0.08 * 0.65 + 0.12
            spline.points[idx].radius = max(0.08, radius_profile)

        obj = bpy.data.objects.new(curve_data.name, curve_data)
        scene.collection.objects.link(obj)
        obj.scale = (1.0, 1.0, 0.58)
        obj.data.materials.append(mat_gold)

        # Delicate inner secondary scroll hugging the obsidian channel near the cardinal gem
        inner_data = bpy.data.curves.new(f"FiligreeScroll_{angle:.2f}_{side}", type="CURVE")
        inner_data.dimensions = "3D"
        inner_data.resolution_u = 16
        inner_data.bevel_depth = 0.0085
        inner_data.bevel_resolution = 5
        inner_data.use_fill_caps = True

        ispline = inner_data.splines.new("POLY")
        m_pts = 11
        ispline.points.add(m_pts - 1)
        for idx in range(m_pts):
            t = idx / float(m_pts - 1)
            da = side * (0.025 + t * 0.105)
            ang = angle + da
            r = (ring_radius - 0.044) - 0.010 * math.sin(t * math.pi)
            x = math.cos(ang) * r
            y = math.sin(ang) * r
            ispline.points[idx].co = (x, y, z + 0.005, 1.0)
            ispline.points[idx].radius = max(0.10, math.sin((1.0 - t * 0.85) * math.pi * 0.85))

        iobj = bpy.data.objects.new(inner_data.name, inner_data)
        scene.collection.objects.link(iobj)
        iobj.scale = (1.0, 1.0, 0.58)
        iobj.data.materials.append(mat_gold)


def render_normal_frame():
    """
    client/assets/frames/frame_normal.png
    Slender, finely forged antique iron/pewter ring (minor_radius=0.044),
    hairline matte bronze inner rim (minor_radius=0.015),
    and 4 tiny understated fantasy diamond notches at N, E, S, W.
    """
    clear_scene()
    scene = bpy.context.scene
    setup_camera_and_render(scene, res=512, ortho_scale=2.38)

    pewter_iron = make_metal_mat(
        "ForgedAntiquePewter",
        base_color=(0.30, 0.33, 0.37),
        metallic=0.88,
        roughness=0.34,
        bump_strength=0.032,
        bump_scale=52.0,
    )
    matte_bronze = make_metal_mat(
        "MatteAntiqueBronze",
        base_color=(0.64, 0.45, 0.25),
        metallic=0.88,
        roughness=0.30,
        bump_strength=0.018,
        bump_scale=64.0,
    )
    dark_chamfer = make_metal_mat(
        "DarkIronRecess",
        base_color=(0.11, 0.13, 0.17),
        metallic=0.72,
        roughness=0.42,
        bump_strength=0.02,
    )

    # Outer forged antique iron/pewter slender ring (minor_radius=0.044)
    add_torus(major_r=1.015, minor_r=0.044, z=0.004, mat=pewter_iron, scale_z=0.56)

    # Subtle dark hairline bevel groove separating outer pewter & inner bronze
    add_torus(major_r=0.979, minor_r=0.010, z=0.010, mat=dark_chamfer, scale_z=0.50)

    # Hairline matte bronze inner rim (minor_radius=0.015)
    add_torus(major_r=0.965, minor_r=0.015, z=0.018, mat=matte_bronze, scale_z=0.60)

    # 4 tiny subtle fantasy diamond notches (Rautenkerben) at cardinal points (N, E, S, W)
    for i in range(4):
        ang = (i / 4.0) * math.tau
        add_diamond_notch(ang, radius=1.015, z=0.019, length_tang=0.058, width_rad=0.035, height_z=0.020, mat=dark_chamfer)
        add_diamond_notch(ang, radius=1.015, z=0.027, length_tang=0.042, width_rad=0.022, height_z=0.018, mat=matte_bronze)

    scene.render.filepath = os.path.join(OUT_DIR, "frame_normal.png")
    bpy.ops.render.render(write_still=True)


def render_premium_frame():
    """
    client/assets/frames/frame_premium.png
    Refined, ultra-delicate antique champagne-gold fantasy frame:
      - Outer champagne antique gold ring (minor_radius=0.042)
      - Fine dark obsidian recess groove (minor_radius=0.028)
      - Hairline antique gold inner rim (minor_radius=0.014)
      - 4 continuous slender curved crescent/leaf filigree ornaments at N, E, S, W
      - 4 tiny faceted moonstone-sapphire accents with gentle pearlescent shimmer
    """
    clear_scene()
    scene = bpy.context.scene
    setup_camera_and_render(scene, res=512, ortho_scale=2.38)

    champagne_gold = make_metal_mat(
        "ChampagneAntiqueGold",
        base_color=(0.82, 0.62, 0.28),
        metallic=0.94,
        roughness=0.23,
        bump_strength=0.016,
        bump_scale=58.0,
    )
    filigree_gold = make_metal_mat(
        "FineFiligreeGold",
        base_color=(0.90, 0.72, 0.36),
        metallic=0.95,
        roughness=0.20,
        bump_strength=0.010,
        bump_scale=68.0,
    )
    obsidian_groove = make_metal_mat(
        "PolishedObsidian",
        base_color=(0.05, 0.07, 0.11),
        metallic=0.30,
        roughness=0.22,
        bump_strength=0.006,
    )
    moonstone_sapphire = make_metal_mat(
        "FacetedMoonstoneSapphire",
        base_color=(0.14, 0.34, 0.66),
        metallic=0.12,
        roughness=0.06,
        bump_strength=0.0,
        emission=(0.24, 0.50, 0.86),
        emission_strength=0.45,
        coat_weight=1.0,
        ior=1.77,
    )

    # Outer champagne antique gold filigree ring (minor_radius=0.042)
    add_torus(major_r=1.005, minor_r=0.042, z=0.008, mat=champagne_gold, scale_z=0.55)

    # Fine dark obsidian recessed channel (minor_radius=0.028)
    add_torus(major_r=0.964, minor_r=0.028, z=0.002, mat=obsidian_groove, scale_z=0.50)

    # Hairline antique gold inner lip (minor_radius=0.014)
    add_torus(major_r=0.932, minor_r=0.014, z=0.020, mat=filigree_gold, scale_z=0.60)

    # 4 slender cardinal crescent/leaf filigree ornaments + tiny faceted moonstone-sapphire gems (N, E, S, W)
    for i in range(4):
        ang = (i / 4.0) * math.tau
        gx, gy = math.cos(ang) * 0.990, math.sin(ang) * 0.990

        # Smooth continuous curved filigree crescent/leaf flourishes
        add_smooth_filigree_crescent(scene, ang, ring_radius=1.008, z=0.022, mat_gold=filigree_gold)

        # Delicate raised marquise/diamond gold bezel setting (seated solidly onto the ring)
        add_diamond_notch(ang, radius=0.990, z=0.028, length_tang=0.054, width_rad=0.048, height_z=0.026, mat=filigree_gold)

        # Seamless subtle outer spear/leaf finial crown connected cleanly to the outer rim (zero gap!)
        fx, fy = math.cos(ang) * 1.044, math.sin(ang) * 1.044
        bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=0.022, radius2=0.002, depth=0.030, location=(fx, fy, 0.020))
        tip = bpy.context.active_object
        tip.rotation_euler = (0.0, 0.0, ang)
        tip.scale = (1.45, 0.72, 0.65)
        tip.data.materials.append(filigree_gold)

        # Tiny faceted moonstone-sapphire jewel (octagonal table-cut gem with flat-shaded facets so it catches crisp specular glints!)
        bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=0.027, radius2=0.013, depth=0.020, location=(gx, gy, 0.043))
        gem = bpy.context.active_object
        gem.rotation_euler = (0.0, 0.0, ang + math.pi / 8.0)
        gem.scale = (0.92, 1.20, 0.78)
        gem.data.materials.append(moonstone_sapphire)

    # 4 tiny understated gold micro-beads at diagonal midpoints (NE, SE, SW, NW) inside obsidian groove
    for i in range(4):
        ang = (i / 4.0) * math.tau + math.pi / 4.0
        bx, by = math.cos(ang) * 0.964, math.sin(ang) * 0.964
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=0.014, location=(bx, by, 0.024))
        bead = bpy.context.active_object
        bead.scale = (1.0, 1.0, 0.65)
        bead.data.materials.append(filigree_gold)
        bpy.ops.object.shade_smooth()

    scene.render.filepath = os.path.join(OUT_DIR, "frame_premium.png")
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    render_normal_frame()
    render_premium_frame()
    print("Blender 5.1.2 Filigree Fantasy Token Frames rendered successfully!")
