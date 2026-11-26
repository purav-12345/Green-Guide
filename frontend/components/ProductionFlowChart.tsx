import React, { useEffect, useState } from 'react';
import { Gem, Factory, Truck, Droplets, Recycle, Star } from 'lucide-react';
import { Card } from '@/components/ui/card';

// TypeScript interfaces
interface MaterialImage {
  id: string;
  url: string;
  material: string;
}

interface ProductionFlowChartProps {
  rawMaterials: string;
  rawMaterialsScore: number;
  manufacturingScore: number;
  transportationScore: number;
  usageScore: number;
  disposalScore: number;
  totalImpactScore: number;
  productName: string;
}

interface MaterialGroup {
  [key: string]: string[];
}

const ProductionFlowChart: React.FC<ProductionFlowChartProps> = ({
  rawMaterials,
  rawMaterialsScore,
  manufacturingScore,
  transportationScore,
  usageScore,
  disposalScore,
  totalImpactScore,
  productName
}) => {
  const [materialImages, setMaterialImages] = useState<MaterialImage[]>([]);
  const [productImage, setProductImage] = useState<string>('');
  const [isLoading, setIsLoading] = useState(true);

  const normalizeMaterial = (material: string | string[]): string => {
    return Array.isArray(material) ? material[0] : material;
  };

  // Function to fetch images from Unsplash
  const fetchMaterialImages = async (materials: string[]) => {
    try {
      const UNSPLASH_ACCESS_KEY = '';
      
      const imagePromises = materials.map(async (material) => {
        const normalizedMaterial = normalizeMaterial(material);
        const response = await fetch(
          `https://api.unsplash.com/search/photos?query=${normalizedMaterial}&per_page=2`,
          {
            headers: {
              Authorization: `Client-ID ${UNSPLASH_ACCESS_KEY}`
            }
          }
        );
        
        const data = await response.json();
        return {
          id: normalizedMaterial,
          url: data.results[0]?.urls.thumb || '/api/placeholder/96/96',
          material: normalizedMaterial
        };
      });

      const images = await Promise.all(imagePromises);
      setMaterialImages(images);
      setIsLoading(false);
    } catch (error) {
      console.error('Error fetching images:', error);
      const placeholderImages = materials.map(material => ({
        id: normalizeMaterial(material),
        url: '/api/placeholder/96/96',
        material: normalizeMaterial(material)
      }));
      setMaterialImages(placeholderImages);
      setIsLoading(false);
    }
  };

  // Function to fetch product image
  const fetchProductImage = async () => {
    try {
      const UNSPLASH_ACCESS_KEY = '';
      const response = await fetch(
        `https://api.unsplash.com/search/photos?query=${productName}&per_page=1`,
        {
          headers: {
            Authorization: `Client-ID ${UNSPLASH_ACCESS_KEY}`
          }
        }
      );
      
      const data = await response.json();
      setProductImage(data.results[0]?.urls.thumb || '/api/placeholder/96/96');
    } catch (error) {
      console.error('Error fetching product image:', error);
      setProductImage('/api/placeholder/96/96');
    }
  };

  // Define material categories and their items
  const getAllMaterialGroups = (materialsString: string): MaterialGroup => {
    const materials = materialsString.split(',').map(m => m.trim());
    
    return {
      'Natural': materials.filter(m => ['hemp', 'wood', 'cotton', 'bamboo', 'wood_sustainably_harvested'].includes(m.toLowerCase())),
      'Synthetic': materials.filter(m => ['rubber_tree', 'recycled_plastic', 'nylon', 'organic_linen'].includes(m.toLowerCase())),
      'Metals': materials.filter(m => ['recycled_steel', 'aluminum', 'recycled_glass'].includes(m.toLowerCase()))
    };
  };

  useEffect(() => {
    const materialsList = rawMaterials.split(',').map(m => m.trim());
    fetchMaterialImages(materialsList);
    fetchProductImage();
  }, [rawMaterials, productName]);

  const materialGroups = getAllMaterialGroups(rawMaterials);

  // Loading state UI
  if (isLoading) {
    return (
      <div className="w-full h-48 flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-900"></div>
      </div>
    );
  }

  const getImageForMaterial = (material: string) => {
    return materialImages.find(img => img.material === material)?.url || '/api/placeholder/96/96';
  };

  return (
    <div className="w-full space-y-8">
      <div className="bg-emerald-700 hover:bg-emerald-600 rounded-xl mb-4 p-1.5 flex justify-center items-center">
        <h3 className="font-semibold text-xl text-white">Production Flow</h3>
      </div>
      
      {/* Raw Materials Section */}
      <div className="grid grid-cols-1 gap-4">
        <Card className="p-4">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Gem className="w-6 h-6" />
              <h4 className="font-semibold">Raw Materials</h4>
            </div>
            <span className={`text-sm font-semibold ${rawMaterialsScore > 8.5 ? "bg-red-200 text-red-600" : "bg-blue-200 text-blue-600"} px-2 py-1 rounded`}>
              Score: {rawMaterialsScore.toFixed(1)}/10
            </span>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {Object.entries(materialGroups).map(([group, items]) => (
              <div key={group} className="border rounded p-3">
                <h5 className="font-medium mb-2">{group}</h5>
                {items.length > 0 ? (
                  <div className="grid grid-cols-2 gap-2">
                    {items.map((material) => (
                      <div key={material} className="text-center">
                        <img
                          src={getImageForMaterial(material)}
                          alt={normalizeMaterial(material)}
                          className="w-24 h-24 mx-auto mb-1 rounded object-cover"
                        />
                        <span className="text-sm">{normalizeMaterial(material)}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex items-center justify-center h-24 text-sm text-gray-500 bg-gray-50 rounded">
                    No {group.toLowerCase()} materials used
                  </div>
                )}
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Process Flow */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {/* Manufacturing */}
        <Card className="p-4 text-center">
          <Factory className="w-8 h-8 mx-auto mb-2" />
          <h4 className="font-medium mb-2">Manufacturing</h4>
          <span className={`text-sm font-semibold ${manufacturingScore > 8.5 ? "bg-red-200 text-red-600" : "bg-blue-200 text-blue-600"} px-2 py-1 rounded`}>
            Score: {manufacturingScore.toFixed(1)}/10
          </span>
        </Card>

        {/* Transportation */}
        <Card className="p-4 text-center">
          <Truck className="w-8 h-8 mx-auto mb-2" />
          <h4 className="font-medium mb-2">Transportation</h4>
          <span className={`text-sm font-semibold ${transportationScore > 8.5 ?"bg-red-200 text-red-600" : "bg-blue-200 text-blue-600"} px-2 py-1 rounded`}>
            Score: {transportationScore.toFixed(1)}/10
          </span>
        </Card>

        {/* Usage */}
        <Card className="p-4 text-center">
          <Droplets className="w-8 h-8 mx-auto mb-2" />
          <h4 className="font-medium mb-2">Usage</h4>
          <span className={`text-sm font-semibold ${usageScore > 8.5 ?"bg-red-200 text-red-600" : "bg-blue-200 text-blue-600"} px-2 py-1 rounded`}>
            Score: {usageScore.toFixed(1)}/10
          </span>
        </Card>

        {/* Disposal */}
        <Card className="p-4 text-center">
          <Recycle className="w-8 h-8 mx-auto mb-2" />
          <h4 className="font-medium mb-2">Disposal</h4>
          <span className={`text-sm font-semibold ${disposalScore > 8.5 ?"bg-red-200 text-red-600" : "bg-blue-200 text-blue-600"} px-2 py-1 rounded`}>
            Score: {disposalScore.toFixed(1)}/10
          </span>
        </Card>
      </div>

      {/* Final Product */}
      <Card className="p-4 text-center max-w-xs mx-auto">
        <img
          src={productImage}
          alt={productName}
          className="w-full h-24 mx-auto mb-2 rounded object-cover"
        />
        <h4 className="font-semibold mb-2">{productName}</h4>
        <div className="flex items-center justify-center gap-2">
          <Star className="w-5 h-5 text-yellow-500" />
          <span className="bg-green-100 text-green-700 px-2 py-1 rounded text-md font-semibold">
            Total Impact Score: {totalImpactScore.toFixed(1)}
          </span>
        </div>
      </Card>
    </div>
  );
};

export default ProductionFlowChart;