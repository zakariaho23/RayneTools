#!/bin/bash
echo "Installing RayneTools 1.1 for Adobe After Effects (macOS)..."

# Enable PlayerDebugMode
for i in {9..18}; do
  defaults write com.adobe.CSXS.$i PlayerDebugMode 1 2>/dev/null
done

TARGET_DIR="$HOME/Library/Application Support/Adobe/CEP/extensions/com.rayne.raynetools"
mkdir -p "$HOME/Library/Application Support/Adobe/CEP/extensions"
rm -rf "$TARGET_DIR"
mkdir -p "$TARGET_DIR"

DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" >/dev/null 2>&1 && pwd )"
cp -R "$DIR/CSXS" "$TARGET_DIR/"
cp -R "$DIR/dist" "$TARGET_DIR/"

echo "SUCCESS! RayneTools 1.1 installed."
echo "Open After Effects -> Window -> Extensions -> RayneTools 1.1"
