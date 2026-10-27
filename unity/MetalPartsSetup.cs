using System.Collections.Generic;
using System.IO;
using UnityEditor;
using UnityEngine;

namespace MetalParts
{
    /// <summary>
    /// Автоматически расставляет PBR-карты по материалам библиотеки MetalParts.
    /// Tools -> Metal Parts -> Настроить материалы
    ///
    /// Материалы (общие для всех партий):
    ///   Fence_Frame  — сталь (столбы, перекладины, профтруба)
    ///   Fence_Grate  — решётка (альфа-клиппинг по альфа-каналу Albedo)
    ///   Fence_Wood   — деревянные ламели (процедурная текстура, без карт нормалей)
    ///   Bld_Surface  — поверхности зданий (бетон, крашеный металл, гофра)
    ///   Bld_Metal    — металл конструкций зданий (трубы, настилы)
    ///   Bld_Poly     — тёмный поликарбонат (полупрозрачный)
    ///   Bld_Plastic  — пластик (корпуса автоматов, баки)
    ///   Bld_Asphalt  — асфальт улицы
    ///   Bld_Wall     — стены комнат
    ///   Bld_Floor    — пол комнат
    ///   Bld_Glass    — тёмное стекло окон
    ///   Bld_Neon     — неон (эмиссия, цвет берётся из _EmissionColor)
    ///
    /// Если модуль использует нестандартную текстуру, для него создаётся отдельный
    /// материал с суффиксом: Bld_Surface_2, Bld_Metal_3 и т.д. Скрипт находит
    /// карты по имени самого материала: Bld_Surface_2_Albedo, Bld_Surface_2_Normal.
    /// </summary>
    public class MetalPartsSetup : EditorWindow
    {
        const string DefaultRoot = "Assets/MetalParts";
        static string Root = DefaultRoot;

        [MenuItem("Tools/Metal Parts/Настроить материалы")]
        static void Open() => GetWindow<MetalPartsSetup>("Metal Parts Setup");

        void OnGUI()
        {
            EditorGUILayout.HelpBox(
                "Ищет материалы MetalParts в проекте и расставляет текстуры\n" +
                "из папки Assets/MetalParts/Textures. Поддерживает URP Lit и HDRP Lit.\n" +
                "Карты ищутся по имени материала: Bld_Surface, Bld_Surface_2 и т.д.",
                MessageType.Info);

            if (GUILayout.Button("Настроить материалы", GUILayout.Height(34)))
                Apply();

            using (new EditorGUILayout.HorizontalScope())
            {
                Root = EditorGUILayout.TextField("Папка модуля", Root);
                if (GUILayout.Button("Обзор", GUILayout.Width(70)))
                {
                    var p = EditorUtility.OpenFolderPanel("Папка модуля", "Assets", "");
                    if (!string.IsNullOrEmpty(p)) Root = ToProjectPath(p);
                }
            }
        }

        static string ToProjectPath(string abs)
        {
            var project = Directory.GetParent(Application.dataPath).FullName.Replace('\\', '/');
            return abs.Replace('\\', '/').Replace(project + "/", "Assets/");
        }

        static Texture2D Find(string name)
        {
            var guids = AssetDatabase.FindAssets(name + " t:Texture2D", new[] { Root + "/Textures" });
            foreach (var g in guids)
            {
                var path = AssetDatabase.GUIDToAssetPath(g);
                if (Path.GetFileNameWithoutExtension(path) == name) return AssetDatabase.LoadAssetAtPath<Texture2D>(path);
            }
            return null;
        }

        /// <summary>Тип материала по имени: Fence_Grate -> grate, Bld_Surface_2 -> surface.</summary>
        public static string KindOf(string name)
        {
            if (name.StartsWith("Fence_Grate")) return "grate";
            if (name.StartsWith("Fence_Frame")) return "frame";
            if (name.StartsWith("Fence_Wood")) return "wood";
            if (name.StartsWith("Bld_Surface")) return "surface";
            if (name.StartsWith("Bld_Metal")) return "metal";
            if (name.StartsWith("Bld_Poly")) return "poly";
            if (name.StartsWith("Bld_Plastic")) return "plastic";
            if (name.StartsWith("Bld_Asphalt")) return "asphalt";
            if (name.StartsWith("Bld_Wall")) return "wall";
            if (name.StartsWith("Bld_Floor")) return "floor";
            if (name.StartsWith("Bld_Glass")) return "glass";
            if (name.StartsWith("Bld_Neon")) return "neon";
            return null;
        }

        public static void Apply()
        {
            var all = AssetDatabase.FindAssets("t:Material");
            var list = new List<Material>();
            foreach (var g in all)
            {
                var m = AssetDatabase.LoadAssetAtPath<Material>(AssetDatabase.GUIDToAssetPath(g));
                if (m && KindOf(m.name) != null) list.Add(m);
            }

            if (list.Count == 0)
            {
                Debug.LogWarning("MetalParts: материалы MetalParts не найдены. " +
                                 "Сначала импортируйте любой OBJ из Models/ и проверьте имена материалов.");
                return;
            }

            foreach (var m in list)
            {
                string kind = KindOf(m.name);
                string prefix = m.name;

                var albedo = Find(prefix + "_Albedo");
                var normal = Find(prefix + "_Normal");
                var orm = Find(prefix + "_Mask_ORM");
                var urp = Find(prefix + "_Mask_URP");

                Set(m, "_BaseMap", albedo);
                Set(m, "_MainTex", albedo);
                Set(m, "_BumpMap", normal);
                Set(m, "_NormalMap", normal);
                Set(m, "_MaskMap", orm);
                Set(m, "_MetallicGlossMap", urp);

                bool metal = kind == "grate" || kind == "frame" || kind == "metal" || kind == "surface";
                Set(m, "_Metallic", metal ? 1f : 0f);
                Set(m, "_Smoothness", SmoothnessOf(kind));
                Set(m, "_Glossiness", SmoothnessOf(kind));
                Set(m, "_BumpScale", 1f);
                Set(m, "_Cutoff", 0.5f);

                if (kind == "grate")
                {
                    if (m.HasProperty("_AlphaClip")) m.SetFloat("_AlphaClip", 1f);
                    if (m.HasProperty("_Surface")) m.SetFloat("_Surface", 1f);
                    if (m.HasProperty("_AlphaToMask")) m.SetFloat("_AlphaToMask", 1f);
                    if (m.HasProperty("_SrcBlend")) m.SetFloat("_SrcBlend", (float)UnityEngine.Rendering.BlendMode.SrcAlpha);
                    if (m.HasProperty("_DstBlend")) m.SetFloat("_DstBlend", (float)UnityEngine.Rendering.BlendMode.OneMinusSrcAlpha);
                    if (m.HasProperty("_ZWrite")) m.SetFloat("_ZWrite", 1f);
                    m.renderQueue = (int)UnityEngine.Rendering.RenderQueue.Transparent;
                    m.EnableKeyword("_ALPHATEST_ON");
                    m.EnableKeyword("_SURFACE_TYPE_TRANSPARENT");
                }

                // поликарбонат: полупрозрачный, гладкий
                if (kind == "poly")
                {
                    if (m.HasProperty("_BaseColor")) m.SetColor("_BaseColor", new Color(0.04f, 0.06f, 0.07f, 0.72f));
                    if (m.HasProperty("_Surface")) m.SetFloat("_Surface", 1f);
                    if (m.HasProperty("_SrcBlend")) m.SetFloat("_SrcBlend", (float)UnityEngine.Rendering.BlendMode.SrcAlpha);
                    if (m.HasProperty("_DstBlend")) m.SetFloat("_DstBlend", (float)UnityEngine.Rendering.BlendMode.OneMinusSrcAlpha);
                    if (m.HasProperty("_ZWrite")) m.SetFloat("_ZWrite", 0f);
                    m.renderQueue = (int)UnityEngine.Rendering.RenderQueue.Transparent;
                    m.EnableKeyword("_SURFACE_TYPE_TRANSPARENT");
                }

                // тёмное стекло окон
                if (kind == "glass")
                {
                    if (m.HasProperty("_BaseColor")) m.SetColor("_BaseColor", new Color(0.04f, 0.08f, 0.09f, 1f));
                }

                // неон: чёрная база + HDR-эмиссия
                if (kind == "neon")
                {
                    var emission = new Color(0.21f, 0.88f, 1f) * 2.2f;
                    if (m.HasProperty("_EmissionColor")) m.SetColor("_EmissionColor", emission);
                    if (m.HasProperty("_EmissionMap")) m.SetTexture("_EmissionMap", null);
                    m.EnableKeyword("_EMISSION");
                    m.globalIlluminationFlags = MaterialGlobalIlluminationFlags.RealtimeEmissive;
                    if (m.HasProperty("_BaseColor")) m.SetColor("_BaseColor", Color.black);
                }

                EditorUtility.SetDirty(m);
                Debug.Log("MetalParts: материал " + m.name + " настроен (" + kind + ").");
            }
            AssetDatabase.SaveAssets();

            Debug.Log("MetalParts: готово. Все партии пакета используют общий набор материалов —" +
                      "собирайте конструкции комбинированием префабов из Models/.");
        }

        static float SmoothnessOf(string kind)
        {
            switch (kind)
            {
                case "wood": return 0.25f;
                case "poly": return 0.8f;
                case "plastic": return 0.5f;
                case "asphalt": return 0.1f;
                case "wall": return 0.35f;
                case "floor": return 0.4f;
                case "glass": return 0.95f;
                default: return 1f;
            }
        }

        static void Set(Material m, string prop, Texture tex)
        {
            if (tex && m.HasProperty(prop)) m.SetTexture(prop, tex);
        }

        static void Set(Material m, string prop, float v)
        {
            if (m.HasProperty(prop)) m.SetFloat(prop, v);
        }
    }
}
