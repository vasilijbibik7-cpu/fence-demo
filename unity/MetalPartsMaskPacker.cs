using System.Collections.Generic;
using System.IO;
using UnityEditor;
using UnityEngine;

namespace MetalParts
{
    /// <summary>
    /// Собирает ORM/URP-маски из отдельных карт Roughness + Metallic (+ AO),
    /// которые лежат в пакете рядом: Bld_Surface_Roughness.jpg и т.д.
    ///
    /// Зачем: Node-сборка кладёт исходные карты ambientCG, а URP/HDRP ждут
    /// упакованную маску (R=AO, G=Roughness/Smoothness, B=Metallic).
    /// Скрипт делает её автоматически — без внешних инструментов и без потери качества.
    ///
    /// Tools -> Metal Parts -> Собрать маски (ORM/URP)
    /// </summary>
    public class MetalPartsMaskPacker : EditorWindow
    {
        const string DefaultRoot = "Assets/MetalParts";
        static string Root = DefaultRoot;

        [MenuItem("Tools/Metal Parts/Собрать маски (ORM/URP)")]
        static void Open() => GetWindow<MetalPartsMaskPacker>("Metal Parts Masks");

        void OnGUI()
        {
            EditorGUILayout.HelpBox(
                "Ищет <Материал>_Roughness и <Материал>_Metallic в Assets/MetalParts/Textures\n" +
                "и создаёт <Материал>_Mask_ORM.png (R=AO, G=Roughness, B=Metallic)\n" +
                "и <Материал>_Mask_URP.png (R=AO, G=Smoothness, B=Metallic).\n" +
                "После сборки маски сразу применяются к материалам.", MessageType.Info);

            if (GUILayout.Button("Собрать маски и применить", GUILayout.Height(34)))
                Pack();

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
                if (Path.GetFileNameWithoutExtension(path) == name)
                    return AssetDatabase.LoadAssetAtPath<Texture2D>(path);
            }
            return null;
        }

        [MenuItem("Tools/Metal Parts/Собрать маски (ORM/URP)", true)]
        static bool PackValidate() => !EditorApplication.isPlayingOrWillChangePlaymode;

        static void Pack()
        {
            var all = AssetDatabase.FindAssets("t:Material");
            var prefixes = new HashSet<string>();
            foreach (var g in all)
            {
                var m = AssetDatabase.LoadAssetAtPath<Material>(AssetDatabase.GUIDToAssetPath(g));
                if (m && MetalPartsSetup.KindOf(m.name) != null) prefixes.Add(m.name);
            }

            if (prefixes.Count == 0)
            {
                Debug.LogWarning("MetalParts: материалы не найдены. Импортируйте модели из Models/.");
                return;
            }

            int made = 0;
            foreach (var prefix in prefixes)
            {
                var rough = Find(prefix + "_Roughness");
                if (!rough) { Debug.LogWarning("MetalParts: нет " + prefix + "_Roughness, пропуск."); continue; }
                var metal = Find(prefix + "_Metallic");
                var ao = Find(prefix + "_AO") ?? Find(prefix + "_AmbientOcclusion");

                var rp = ReadPixels(rough);
                var mp = metal ? ReadPixels(metal) : null;
                var ap = ao ? ReadPixels(ao) : null;

                int w = rough.width, h = rough.height;
                var orm = new Texture2D(w, h, TextureFormat.RGBA32, false);
                var urp = new Texture2D(w, h, TextureFormat.RGBA32, false);
                var oc = new Color[w * h];
                var uc = new Color[w * h];
                for (int i = 0; i < oc.Length; i++)
                {
                    float r = rp[i].r;
                    float m = mp != null ? Sample(mp, i, w * h).r : 0f;
                    float a = ap != null ? Sample(ap, i, w * h).r : 1f;
                    oc[i] = new Color(a, r, m, 1f);
                    uc[i] = new Color(a, 1f - r, m, 1f);
                }
                orm.SetPixels(oc); orm.Apply();
                urp.SetPixels(uc); urp.Apply();

                WritePng(orm, Path.Combine(Root, "Textures", prefix + "_Mask_ORM.png"));
                WritePng(urp, Path.Combine(Root, "Textures", prefix + "_Mask_URP.png"));
                made++;
                Debug.Log("MetalParts: маски для " + prefix + " собраны.");
            }

            AssetDatabase.Refresh();
            MetalPartsSetup.Apply();
            Debug.Log("MetalParts: готово, масок собрано: " + made + ".");
        }

        /// <summary>Пиксель по индексу с нормализацией размера (AO/металл бывают другого разрешения).</summary>
        static Color Sample(Color[] px, int i, int count)
        {
            int j = Mathf.Clamp(Mathf.RoundToInt((float)i / count * px.Length), 0, px.Length - 1);
            return px[j];
        }

        static Color[] ReadPixels(Texture2D tex)
        {
            var path = AssetDatabase.GetAssetPath(tex);
            var imp = AssetImporter.GetAtPath(path) as TextureImporter;
            bool wasReadable = imp != null && imp.isReadable;
            if (imp != null && !wasReadable)
            {
                imp.isReadable = true;
                imp.SaveAndReimport();
                tex = AssetDatabase.LoadAssetAtPath<Texture2D>(path);
            }
            var px = tex.GetPixels();
            if (imp != null && !wasReadable)
            {
                imp.isReadable = false;
                imp.SaveAndReimport();
            }
            return px;
        }

        static void WritePng(Texture2D tex, string projectPath)
        {
            var abs = Path.GetFullPath(projectPath);
            File.WriteAllBytes(abs, tex.EncodeToPNG());
            Object.DestroyImmediate(tex);
            AssetDatabase.ImportAsset(projectPath.Replace('\\', '/'));
            var imp = AssetImporter.GetAtPath(projectPath.Replace('\\', '/')) as TextureImporter;
            if (imp != null)
            {
                imp.sRGBTexture = false;
                imp.textureType = TextureImporterType.Default;
                imp.mipmapEnabled = true;
                imp.SaveAndReimport();
            }
        }
    }
}
