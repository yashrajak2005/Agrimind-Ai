import tensorflow as tf
from tensorflow.keras.preprocessing.image import ImageDataGenerator
from tensorflow.keras.applications import MobileNetV2
from tensorflow.keras.layers import Dense, GlobalAveragePooling2D
from tensorflow.keras.models import Model
import os
import subprocess

# ---------------------------------------------------------
# AgriMind - Plant Disease Model Training Script
# ---------------------------------------------------------
# Instructions:
# 1. Install dependencies: pip install tensorflow tensorflowjs
# 2. Prepare a dataset directory structured like this:
#    dataset/
#       train/
#           healthy/
#               img1.jpg
#           early_blight/
#               img2.jpg
#           late_blight/
#               img3.jpg
# 3. Run this script: python train_model.py
# 4. Copy the generated 'tfjs_model' folder into your website folder as 'model'
# ---------------------------------------------------------

# Configuration
DATASET_DIR = 'dataset/train' # Path to your training images
IMG_SIZE = (224, 224)
BATCH_SIZE = 32
EPOCHS = 10
NUM_CLASSES = 3 # Change this based on your dataset classes

def build_model(num_classes):
    print("Building MobileNetV2 base model...")
    # Load MobileNetV2 pre-trained on ImageNet without the top classification layer
    base_model = MobileNetV2(weights='imagenet', include_top=False, input_shape=(224, 224, 3))
    
    # Freeze the base model
    base_model.trainable = False

    # Add custom layers for our specific disease classes
    x = base_model.output
    x = GlobalAveragePooling2D()(x)
    x = Dense(128, activation='relu')(x)
    predictions = Dense(num_classes, activation='softmax')(x)

    model = Model(inputs=base_model.input, outputs=predictions)
    
    model.compile(optimizer='adam', 
                  loss='categorical_crossentropy', 
                  metrics=['accuracy'])
    return model

def main():
    if not os.path.exists(DATASET_DIR):
        print(f"Error: Dataset directory '{DATASET_DIR}' not found.")
        print("Please create the directory and add your images before running.")
        return

    # 1. Load Data
    print("Loading dataset...")
    datagen = ImageDataGenerator(
        rescale=1./255,
        rotation_range=20,
        width_shift_range=0.2,
        height_shift_range=0.2,
        horizontal_flip=True,
        validation_split=0.2 # Use 20% for validation
    )

    train_generator = datagen.flow_from_directory(
        DATASET_DIR,
        target_size=IMG_SIZE,
        batch_size=BATCH_SIZE,
        class_mode='categorical',
        subset='training'
    )

    validation_generator = datagen.flow_from_directory(
        DATASET_DIR,
        target_size=IMG_SIZE,
        batch_size=BATCH_SIZE,
        class_mode='categorical',
        subset='validation'
    )
    
    # Save the class names to a JSON file for the web app to use
    class_names = list(train_generator.class_indices.keys())
    import json
    with open('class_names.json', 'w') as f:
        json.dump(class_names, f)
    print(f"Detected classes: {class_names}")

    num_classes = len(class_names)

    # 2. Build Model
    model = build_model(num_classes)

    # 3. Train Model
    print("Starting training...")
    model.fit(
        train_generator,
        epochs=EPOCHS,
        validation_data=validation_generator
    )

    # 4. Save Keras Model
    model.save('plant_disease_model.h5')
    print("Model saved as 'plant_disease_model.h5'")

    # 5. Convert to TensorFlow.js format
    print("Converting model to TensorFlow.js format...")
    try:
        subprocess.run([
            'tensorflowjs_converter', 
            '--input_format', 'keras', 
            'plant_disease_model.h5', 
            'tfjs_model'
        ], check=True)
        print("Success! The TensorFlow.js model is saved in the 'tfjs_model' directory.")
        print("Move the 'tfjs_model' directory to your website and rename it to 'model'.")
        print("Also copy 'class_names.json' to your website directory.")
    except Exception as e:
        print(f"Error during conversion: {e}")
        print("Make sure tensorflowjs is installed: pip install tensorflowjs")

if __name__ == '__main__':
    main()
