// import { Button } from "@/components/ui/button"
// import {
//   Dialog,
//   DialogContent,
//   DialogHeader,
//   DialogTitle,
//   DialogTrigger,
// } from "@/components/ui/dialog"
// import { X, Info } from "lucide-react"
// import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
// import ProductionFlowChart from "./ProductionFlowChart"

// interface Product {
//   product_id: string
//   product_name: string
//   raw_materials: string
//   raw_materials_score: number
//   manufacturing_score: number
//   transportation_score: number
//   usage_score: number
//   disposal_score: number
//   total_impact_score: number
//   carbon_footprint: number
//   water_footprint: number
//   category: string
//   brand_name: string
//   price: number
// }

// interface ProductDetailModalProps {
//   product: Product
//   onClose: () => void
// }

// export default function ProductModal({ product, onClose }: ProductDetailModalProps) {
// //   const impactCategories = [
// //     { name: "Raw Materials", score: product.raw_materials_score, icon: <Leaf className="w-5 h-5" />, description: "Environmental impact of sourcing and processing raw materials" },
// //     { name: "Manufacturing", score: product.manufacturing_score, icon: <Factory className="w-5 h-5" />, description: "Impact of the manufacturing process, including energy use and waste" },
// //     { name: "Transportation", score: product.transportation_score, icon: <Truck className="w-5 h-5" />, description: "Environmental cost of transporting the product" },
// //     { name: "Usage", score: product.usage_score, icon: <Droplets className="w-5 h-5" />, description: "Impact of the product during its use phase" },
// //     { name: "Disposal", score: product.disposal_score, icon: <Recycle className="w-5 h-5" />, description: "Environmental impact of product disposal or recycling" },
// //   ]

//   return (
//     <Dialog>
//       <DialogTrigger asChild>
//         <Button className="w-full">View Details</Button>
//       </DialogTrigger>
//       <DialogContent className="sm:max-w-[1000px] max-h-[80vh] overflow-y-auto">
//         <DialogHeader>
//           <DialogTitle className="text-2xl font-bold text-center">{product.product_name}</DialogTitle>
//         </DialogHeader>
//         <button
//           onClick={onClose}
//           className="absolute right-4 top-4 rounded-sm opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none data-[state=open]:bg-accent data-[state=open]:text-muted-foreground"
//           aria-label="Close dialog"
//         >
//           <X className="h-4 w-4" />
//         </button>
//         <div className="grid gap-6 py-4">
//           <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
//             <div>
//             <div className="bg-emerald-700 hover:bg-emerald-600 rounded-xl mb-4 p-1.5 flex justify-center items-center">
//                 <h3 className="font-semibold text-xl text-white">Product Details</h3>
//               </div>
//               <dl className="space-y-1">
//                 <div className="flex space-x-3">
//                   <dt className="font-medium">Brand:</dt>
//                   <dd className="font-semibold">{product.brand_name}</dd>
//                 </div>
//                 <div className="flex space-x-3">
//                   <dt className="font-medium">Category:</dt>
//                   <dd className="font-semibold">{product.category}</dd>
//                 </div>
//                 <div className="flex space-x-3">
//                   <dt className="font-medium">Price:</dt>
//                   <dd className="font-semibold">₹{product.price.toFixed(2)}</dd>
//                 </div>
//                 <div className="flex space-x-3">
//                   <dt className="font-medium">Raw Materials:</dt>
//                   <dd className="text-right font-semibold">{product.raw_materials}</dd>
//                 </div>
//               </dl>
//             </div>
//             <div>
//               <div className="bg-emerald-700 hover:bg-emerald-600 rounded-xl mb-4 p-1.5 flex justify-center items-center">
//                 <h3 className="font-semibold text-xl text-white">Environmental Impact</h3>
//               </div>
//               <dl className="space-y-1">
//                 <div className="flex space-x-3 items-center">
//                   <dt className="font-medium">Total Impact Score:</dt>
//                   <dd className="flex items-center">
//                     <span className={`mr-2 font-semibold ${product.total_impact_score > 35 ? "text-red-600" : "text-green-600"}`}>
//                         {product.total_impact_score.toFixed(1)}
//                     </span>
//                     <TooltipProvider>
//                       <Tooltip>
//                         <TooltipTrigger>
//                           <Info className="h-4 w-4 text-gray-400" />
//                         </TooltipTrigger>
//                         <TooltipContent>
//                           <p>Overall environmental impact score of the product</p>
//                         </TooltipContent>
//                       </Tooltip>
//                     </TooltipProvider>
//                   </dd>
//                 </div>
//                 <div className="flex space-x-3">
//                   <dt className="font-medium">Carbon Footprint:</dt>
//                   <dd className="font-semibold text-orange-500">{product.carbon_footprint.toFixed(2)} kg CO2e</dd>
//                 </div>
//                 <div className="flex space-x-3 mb-4">
//                   <dt className="font-medium">Water Footprint:</dt>
//                   <dd className="font-semibold text-blue-600">{product.water_footprint.toFixed(2)} liters</dd>
//                 </div>
//                 <div className="">
//                     {product.carbon_footprint < 5 && product.water_footprint < 50 ? (
//                         <div className="bg-emerald-100 p-2 text-sm rounded-md ">
//                             <p>Your product has a low environmental impact score making it a sustainable choice.</p>
//                         </div>
//                     ) : (
//                         product.carbon_footprint < 50 && product.water_footprint < 1000 ? (
//                             <div className="bg-yellow-100 p-2 text-sm rounded-md ">
//                                 <p>Your product has a moderate environmental impact score. Consider more sustainable alternatives.</p>
//                             </div>
//                         ) : (
//                             <div className="bg-red-100 p-2 text-sm rounded-md ">
//                                 <p>Your product has a high environmental impact score. Consider more sustainable alternatives.</p>
//                             </div>
//                         )
//                     )}
//                 </div>
//               </dl>
//             </div>
//           </div>
          
//           {/* <RawMaterialsFlow 
//             rawMaterials={product.raw_materials}
//             rawMaterialsScore={product.raw_materials_score}
//           /> */}
//           <ProductionFlowChart
//             rawMaterials={product.raw_materials}
//             rawMaterialsScore={product.raw_materials_score}
//             manufacturingScore={product.manufacturing_score}
//             transportationScore={product.transportation_score}
//             usageScore={product.usage_score}
//             disposalScore={product.disposal_score}
//             totalImpactScore={product.total_impact_score}
//             productName={product.product_name}
//         />
          
//           {/* <div>
//             <h3 className="font-semibold text-lg mb-4">Lifecycle Analysis</h3>
//             <div className="space-y-4">
//               {impactCategories.map((category) => (
//                 <div key={category.name} className="flex items-center gap-4">
//                   {category.icon}
//                   <div className="flex-1">
//                     <div className="flex justify-between mb-1">
//                       <span className="text-sm font-medium">{category.name}</span>
//                       <div className="flex items-center">
//                         <span className="text-sm font-medium mr-2">{category.score.toFixed(1)}/10</span>
//                         <TooltipProvider>
//                           <Tooltip>
//                             <TooltipTrigger>
//                               <Info className="h-4 w-4 text-gray-400" />
//                             </TooltipTrigger>
//                             <TooltipContent>
//                               <p>{category.description}</p>
//                             </TooltipContent>
//                           </Tooltip>
//                         </TooltipProvider>
//                       </div>
//                     </div>
//                     <Progress value={category.score * 10} className="h-2" />
//                   </div>
//                 </div>
//               ))}
//             </div>
//           </div>
//            */}
//           <Button className="w-full font-semibold text-md bg-emerald-800 hover:bg-emerald-600">Add to Cart</Button>
//         </div>
//       </DialogContent>
//     </Dialog>
//   )
// }

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { X, Info } from "lucide-react"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import ProductionFlowChart from "./ProductionFlowChart"

interface Product {
  product_id: string
  product_name: string
  raw_materials: string
  raw_materials_score: number
  manufacturing_score: number
  transportation_score: number
  usage_score: number
  disposal_score: number
  total_impact_score: number
  carbon_footprint: number
  water_footprint: number
  category: string
  brand_name: string
  price: number
}

interface ProductDetailModalProps {
  product: Product
  isOpen: boolean
  onClose: () => void
}

export default function ProductModal({ product, isOpen, onClose }: ProductDetailModalProps) {
  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[1000px] max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-2xl font-bold text-center">{product.product_name}</DialogTitle>
        </DialogHeader>
        <button
          onClick={onClose}
          className="absolute right-4 top-4 rounded-sm opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none data-[state=open]:bg-accent data-[state=open]:text-muted-foreground"
          aria-label="Close dialog"
        >
          <X className="h-4 w-4" />
        </button>
        <div className="grid gap-6 py-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <div className="bg-emerald-700 hover:bg-emerald-600 rounded-xl mb-4 p-1.5 flex justify-center items-center">
                <h3 className="font-semibold text-xl text-white">Product Details</h3>
              </div>
              <dl className="space-y-1">
                <div className="flex space-x-3">
                  <dt className="font-medium">Brand:</dt>
                  <dd className="font-semibold">{product.brand_name}</dd>
                </div>
                <div className="flex space-x-3">
                  <dt className="font-medium">Category:</dt>
                  <dd className="font-semibold">{product.category}</dd>
                </div>
                <div className="flex space-x-3">
                  <dt className="font-medium">Price:</dt>
                  <dd className="font-semibold">₹{product.price.toFixed(2)}</dd>
                </div>
                <div className="flex space-x-3">
                  <dt className="font-medium">Raw Materials:</dt>
                  <dd className="text-right font-semibold">{product.raw_materials}</dd>
                </div>
              </dl>
            </div>
            <div>
              <div className="bg-emerald-700 hover:bg-emerald-600 rounded-xl mb-4 p-1.5 flex justify-center items-center">
                <h3 className="font-semibold text-xl text-white">Environmental Impact</h3>
              </div>
              <dl className="space-y-1">
                <div className="flex space-x-3 items-center">
                  <dt className="font-medium">Total Impact Score:</dt>
                  <dd className="flex items-center">
                    <span className={`mr-2 font-semibold ${product.total_impact_score > 35 ? "text-red-600" : "text-green-600"}`}>
                      {product.total_impact_score.toFixed(1)}
                    </span>
                    <TooltipProvider>
                      <Tooltip>
                        <TooltipTrigger>
                          <Info className="h-4 w-4 text-gray-400" />
                        </TooltipTrigger>
                        <TooltipContent>
                          <p>Overall environmental impact score of the product</p>
                        </TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  </dd>
                </div>
                <div className="flex space-x-3">
                  <dt className="font-medium">Carbon Footprint:</dt>
                  <dd className="font-semibold text-orange-500">{product.carbon_footprint.toFixed(2)} kg CO2e</dd>
                </div>
                <div className="flex space-x-3 mb-4">
                  <dt className="font-medium">Water Footprint:</dt>
                  <dd className="font-semibold text-blue-600">{product.water_footprint.toFixed(2)} liters</dd>
                </div>
                <div className="">
                  {product.carbon_footprint < 5 && product.water_footprint < 75 ? (
                    <div className="bg-emerald-100 p-2 text-sm rounded-md ">
                      <p>Your product has a low environmental impact score making it a sustainable choice.</p>
                    </div>
                  ) : product.carbon_footprint < 50 && product.water_footprint < 1000 ? (
                    <div className="bg-yellow-100 p-2 text-sm rounded-md ">
                      <p>Your product has a moderate environmental impact score. Consider more sustainable alternatives.</p>
                    </div>
                  ) : (
                    <div className="bg-red-100 p-2 text-sm rounded-md ">
                      <p>Your product has a high environmental impact score. Consider more sustainable alternatives.</p>
                    </div>
                  )}
                </div>
              </dl>
            </div>
          </div>
          
          <ProductionFlowChart
            rawMaterials={product.raw_materials}
            rawMaterialsScore={product.raw_materials_score}
            manufacturingScore={product.manufacturing_score}
            transportationScore={product.transportation_score}
            usageScore={product.usage_score}
            disposalScore={product.disposal_score}
            totalImpactScore={product.total_impact_score}
            productName={product.product_name}
          />
          
          <Button className="w-full font-semibold text-md bg-emerald-800 hover:bg-emerald-600">Add to Cart</Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}