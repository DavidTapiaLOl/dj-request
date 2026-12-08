import { Platform } from "react-native";
import { File } from "expo-file-system";
import type { ImagePickerAsset } from "expo-image-picker";
import type { ProfilePhotoUpload } from "@/api/dto";
import { buildProfilePhotoUploadForPlatform } from "./profilePhotoPayload";

export async function buildProfilePhotoUpload(
  asset: ImagePickerAsset
): Promise<ProfilePhotoUpload | null> {
  return await buildProfilePhotoUploadForPlatform(asset, {
    platform: Platform.OS === "web" ? "web" : "native",
    createFile: (uri) => new File(uri),
  });
}
