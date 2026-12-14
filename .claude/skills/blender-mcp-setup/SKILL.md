---
name: blender-mcp-setup
description: How Ibrahim can connect Blender to Claude on his own computer via the blender-mcp server (ahujasid/mcp-for-blender, GPL-3) for 3D scenes and renders. Use when a video needs real 3D modeling/rendering; it cannot run in the cloud container.
---
# Blender MCP (على جهاز إبراهيم بس)

مش شغال في الكونتينر السحابي (مفيش Blender). على جهازك:
1. نزّل Blender 4.x، و`uv` (https://docs.astral.sh/uv/).
2. من المستودع github.com/ahujasid/mcp-for-blender نزّل `addon.py` → Blender: Edit › Preferences › Add-ons › Install from Disk › فعّله › من الشريط الجانبي (N) تبويب BlenderMCP › Connect.
3. في Claude Desktop/Code أضف سيرفر MCP: الأمر `uvx blender-mcp`.
4. اقفل خيارات التليمتري/الأصول المدفوعة لو مش محتاجها (اقرا README المستودع).
بعد كده: اطلب مشهد 3D، اعمله رندر PNG/MP4 من Blender، وارفعه في `tawaqqa/video/public/` علشان يدخل في Remotion.
